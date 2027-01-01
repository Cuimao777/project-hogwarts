// The gamekeeper's timber hut, pumpkin patch, stone outbuilding and paddock.
import { Geo, TAU, add, sub, mul, mad, cross, norm, lerp, clamp, smoothstep, noise2, rng, spline, dist, AN } from './geo.js';
import { sides, wall, hole, windowIn, doorIn, gableRoof, chimney, crook, crookPt, steps, keep } from './arch.js';
import { barrel, crate, sack, log, woodpile, bucket, cauldron, lantern, wallLamp, pot, bush, tuft, ivy, fence, fieldGate, patch, track, rock, placeLamp, placeBench, pumpkin, table, bench, signBoard } from './props.js';

/** Thick, soft thatched roof over w x d. */
export function thatchRoof(g, w, d, y, h, o = {}) {
  const over = o.over ?? 0.7, th = o.th ?? 0.4, hw = w / 2 + over * 0.8, hd = d / 2, ext = hd + over, slope = h / hd, seed = o.seed || 3;
  const hipK = o.hip ?? 0; // half-hip
  const Y = (x, zz) => { const u = x / hw, t = zz / ext; return y + h - zz * slope - (o.sag ?? 0.18) * (1 - u * u) * (1 - t * 0.5) + 0.25 * t * t * t + (g.lo ? 0 : noise2(x * 0.4 + seed, zz * 0.5) * 0.07); };
  const nu = g.lo ? 2 : g.seg(14, 5), nv = g.lo ? 2 : g.seg(8, 4);
  keep(g, () => {
    g.m('thatch'); g.c(o.tint ?? 1);
    // cross-section loop from eave underside, round the lip, up to the ridge
    const L = Math.hypot(ext, ext * slope);
    for (const s of [1, -1]) {
      const sec = (v) => { // returns [zz, dy, inset]
        if (v < 0.12) { const t = v / 0.12; return [lerp(hd - 0.1, ext - 0.1, t), -th]; }
        if (v < 0.3) { const a = ((v - 0.12) / 0.18) * Math.PI; return [ext - 0.1 + Math.sin(a) * th * 0.6, -th / 2 - Math.cos(a) * th / 2]; }
        const t = (v - 0.3) / 0.7; return [lerp(ext - 0.1, 0, t), 0.06 * Math.sin(t * Math.PI)];
      };
      const rows = g.lo ? 4 : g.hi ? 16 : 8;
      g.surf(nu, rows, (u, v) => {
        const [zz, dy] = sec(g.lo ? lerp(0.3, 1, v) : v); let x = lerp(-hw, hw, s > 0 ? u : 1 - u);
        const e = Math.abs(x) / hw, round = smoothstep(0.86, 1, e);
        const shrink = hipK * (1 - zz / ext);
        x *= 1 - shrink;
        return [x, Y(x, zz) + dy - round * th * 0.5 * (v > 0.2 ? 1 : 0), s * zz];
      }, { uv: (u, v, p) => [p[0] * s + seed, v * L * 1.2], pv: (u, v) => { g.ao(v < 0.13 ? 0.45 : 1); g.moss(0.5 * (1 - v) * (s < 0 ? 1.3 : 0.8)); } });
      g.ao(1); g.moss(0);
      if (g.lo) g.surf(nu, 1, (u, v) => { const x = lerp(-hw, hw, s > 0 ? u : 1 - u); return [x, Y(x, ext - 0.1) - (v ? 0 : th), s * (ext - 0.1)]; });
      if (!g.lo) for (const e of [-1, 1]) g.surf(8, 2, (u, v) => { const zz = lerp(ext - 0.1, 0, u), x = e * hw * (1 - hipK * (1 - zz / ext)); const yy = Y(e * hw, zz); return [x - e * (v === 0.5 ? -0.12 : v === 0 ? 0.5 : 0), yy - th * (v === 0 ? 1.15 : v === 0.5 ? 0.8 : 0.5), s * zz]; }, { flip: e * s < 0, pv: () => g.ao(0.7) });
      g.ao(1);
    }
    // block-cut ridge
    if (!g.lo) {
      g.c(0.8, 0.78, 0.72); const rw = hw * (1 - hipK) + 0.02, n = g.hi ? 24 : 6;
      for (const s of [1, -1]) g.surf(n, 2, (u, v) => { const x = lerp(-rw, rw, s > 0 ? u : 1 - u), sc = g.hi ? (Math.abs(((u * n) % 2) - 1)) * 0.18 : 0.1, zz = (1 - v) * (0.75 + sc); return [x, Y(x / (1 - hipK || 1), zz) + 0.1 + (v === 0 ? -0.08 : 0.03), s * zz]; });
      if (g.hi) { g.m('timber_dark'); for (const s of [1, -1]) for (const zz of [0.3, 0.6]) { const p = []; for (let i = 0; i <= 8; i++) { const x = lerp(-rw, rw, i / 8); p.push([x, Y(x, zz) + 0.15, s * zz]); } g.tube(p, 0.018, { seg: 3 }); } }
    }
  });
  return { Y, at: (x, z) => Y(x, Math.abs(z)) };
}

function hutBody(g, S, grp, out) {
  const w = 9, d = 7, fl = 0.45, H = 3.7, rise = 4.3;
  const R = g.R;
  // rubble plinth
  g.m('rubble_old'); g.c(0.9);
  g.b(-w / 2 - 0.15, -2.5, -d / 2 - 0.15, w / 2 + 0.15, fl, d / 2 + 0.15, { ch: 0.06, skip: 'y' });
  const openings = [
    [hole(0.3, fl, 1.7, 2.6, { door: true }), hole(-2.6, fl + 1.15, 1.5, 1.25), hole(2.9, fl + 1.15, 1.3, 1.25)],
    [hole(0.6, fl + 1.2, 1.2, 1.1)],
    [hole(-1.8, fl + 1.2, 1.3, 1.1), hole(2.2, fl + 1.5, 0.8, 0.8)],
    [hole(-2.2, fl + 1.3, 0.8, 1.0)],
  ];
  sides(g, w, d, (i, L) => {
    const hs = openings[i];
    g.m('boards'); g.c(0.95); g.shift();
    if (g.lo) { wall(g, -L / 2, L / 2, fl, H, []); for (const h of hs) (h.door ? doorIn : windowIn)(g, h, { flat: true, group: grp, mat: h.door ? 'planks_dark' : 'window_lit' }); return; }
    wall(g, -L / 2, L / 2, fl, H, hs, 0.18, { reveal: 'timber_dark' });
    for (const h of hs) {
      if (h.door) {
        doorIn(g, h, { depth: 0.16, trim: 'timber_dark', tw: 0.22, mat: 'planks', tint: 0.6, step: false });
        if (g.hi) { g.m('timber_dark'); for (const y of [0.5, 1.4, 2.3]) g.b(h.x0 + 0.05, h.y0 + y, -0.16, h.x1 - 0.05, h.y0 + y + 0.16, -0.12, 0.01); g.beam([h.x0 + 0.2, h.y0 + 0.65, -0.14], [h.x1 - 0.2, h.y0 + 1.4, -0.14], 0.04, 0.14); g.beam([h.x0 + 0.2, h.y0 + 1.55, -0.14], [h.x1 - 0.2, h.y0 + 2.3, -0.14], 0.04, 0.14) }
      } else {
        windowIn(g, h, { depth: 0.16, trim: 'timber_dark', tw: 0.14, group: grp, mat: 'window_lit', mullion: 'timber_dark', shutters: i === 0, shutterMat: 'planks_dark', open: 0.2 + (h.cx > 0 ? 0.5 : 0), box: i === 0 && h.cx < 0 ? [1, 0.75, 0.4] : false });
      }
    }
    // exposed frame
    g.m('timber_dark'); g.c(1);
    g.beam([-L / 2 - 0.1, fl + 0.1, 0.06], [L / 2 + 0.1, fl + 0.1, 0.06], 0.2, 0.24, { rough: 1 });
    g.beam([-L / 2 - 0.25, H - 0.1, 0.06], [L / 2 + 0.25, H - 0.1, 0.06], 0.22, 0.26, { rough: 1 });
    const postsX = [-L / 2 + 0.1, L / 2 - 0.1];
    for (const h of hs) postsX.push(h.x0 - 0.3 - (i === 0 && !h.door ? h.w / 2 + 0.05 : 0) , h.x1 + 0.3 + (i === 0 && !h.door ? h.w / 2 + 0.05 : 0));
    const px = postsX.filter((x) => Math.abs(x) <= L / 2).sort((a, b) => a - b).filter((x, k, a) => k === 0 || x - a[k - 1] > 0.5);
    for (const x of px) if (!hs.some((h) => x > h.x0 - 0.2 && x < h.x1 + 0.2)) g.beam([x, fl, 0.05], [x + (R() - 0.5) * 0.06, H, 0.05], 0.22, 0.16, { rough: 1, up: [0, 0, 1] });
    if (g.hi) for (const s of [-1, 1]) { const x0 = s * (L / 2 - 0.15); if (!hs.some((h) => Math.abs(h.cx - x0) < 2.2)) g.beam([x0, H - 1.3, 0.05], [x0 - s * 1.0, H - 0.2, 0.05], 0.12, 0.16); }
  });
  // gables in vertical boarding
  const roofO = { over: 0.75, th: 0.42, sag: 0.22, seed: 5 };
  const rf = thatchRoof(g, w, d, H + 0.25, rise, roofO);
  for (const s of [1, -1]) {
    g.push(); g.transform([s * w / 2, 0, 0], s * Math.PI / 2);
    g.m('planks'); g.c(0.8);
    const hs = s > 0 ? [hole(0, H + 0.9, 0.8, 0.9)] : [];
    if (g.lo) g.t3([-d / 2, H, 0], [d / 2, H, 0], [0, H + rise, 0]);
    else { wall(g, -d / 2, d / 2, H - 0.01, H + rise, hs, 0.15, { top: (x) => rf.Y(s * w / 2, Math.abs(x)) - 0.2, n: 6, kx: [0] }); for (const h of hs) windowIn(g, h, { depth: 0.15, trim: 'timber_dark', tw: 0.1, group: grp, mat: 'window_lit' });
      g.m('timber_dark'); for (const x of [-1.3, 1.3]) g.beam([x, H, 0.04], [x, rf.Y(s * w / 2, 1.3) - 0.3, 0.04], 0.16, 0.12, { up: [0, 0, 1] }); g.beam([-2.2, H + 2.0, 0.05], [2.2, H + 2.0, 0.05], 0.12, 0.18); }
    g.pop();
  }
  // fill between wall plate and thatch
  g.m('planks_dark'); g.b(-w / 2 + 0.02, H - 0.05, -d / 2 + 0.02, w / 2 - 0.02, H + 0.3, d / 2 - 0.02, 'y');

  // massive stone chimney breast on the -x gable
  g.m('rubble_old'); g.c(0.95); g.shift();
  const cx = -w / 2 - 0.55;
  g.b(cx - 0.75, -2.5, -0.9, cx + 0.7, 3.0, 1.7, { ch: 0.08, skip: 'y' });
  // sloped shoulders
  const sh = (y0, y1, a, b) => { const P = (r, y) => [[cx - r[0], y, 0.4 - r[1]], [cx + r[2], y, 0.4 - r[1]], [cx + r[2], y, 0.4 + r[1]], [cx - r[0], y, 0.4 + r[1]]]; const A = P(a, y0), B = P(b, y1); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, m = mul(add(A[i], A[j]), 0.5); g.qo(A[i], A[j], B[j], B[i], [m[0] - cx, 0.5, m[2] - 0.4]); } };
  sh(3.0, 4.2, [0.75, 1.3, 0.7], [0.55, 0.7, 0.6]);
  g.b(cx - 0.55, 4.2, -0.3, cx + 0.6, 9.3, 1.1, { ch: 0.06, skip: 'y' });
  if (g.hi) for (let i = 0; i < 14; i++) { // proud stones
    const y = R.range(0, 9), lo = y < 3; if (y > 2.9 && y < 4.3) continue; const zz = lo ? R.range(-0.7, 1.5) : R.range(-0.15, 0.95), xx = cx - (lo ? 0.75 : 0.55);
    g.m('fieldstone'); g.jit(0.15, 0.85); g.b(xx - 0.03, y, zz - 0.2, xx + 0.1, y + R.range(0.18, 0.3), zz + R.range(0.1, 0.25), 0.04);
  }
  g.m('trim_dark'); g.c(0.8); g.b(cx - 0.68, 9.3, -0.43, cx + 0.73, 9.55, 1.23, 0.05); g.b(cx - 0.5, 9.55, -0.25, cx + 0.55, 9.8, 1.05, 0.04);
  g.m('terracotta'); g.c(0.7); for (const z of [0.1, 0.7]) g.rev([[0.24, 0], [0.19, 0.5], [0.23, 0.62], [0.21, 0.75], [0.15, 0.75], [0.15, 0.4]], g.seg(10, 5), { x: cx, y: 9.8, z });
  out.chimney = [cx, 10.6, 0.4];

  const px = 0.3, pz = d / 2;
  // cross-gable? a pair of stout jambs and a heavy lintel instead of a porch that would cut the thatch
  g.m('timber_dark'); g.c(1);
  g.beam([px - 1.3, fl + 2.95, pz + 0.12], [px + 1.3, fl + 2.98, pz + 0.12], 0.26, 0.3, { rough: 1 });
  out.lamp = wallLamp(g, px - 1.35, 3.05, pz + 0.1, grp);
  g.m('trim_dark'); g.c(0.9); g.push(); g.translate(px, fl, pz); steps(g, 2.4, fl, 2, 0.45, { foot: 1 }); g.b(-1.3, -1.5, -0.1, 1.3, 0, 0.5, 0.03); g.pop();

}

export default function buildHut(S, ctx) {
  const G = S.plan.grounds, hut = G.hagrid_hut; if (!hut) return;
  const F = S.frame(hut.center[0], hut.center[1], hut.yaw, S.H(...hut.center)); F.tag = 'grounds:hut';
  const grp = S.group('hut', 'hearth');
  const warp = { leanX: 0.12, leanZ: -0.08, twist: 0.015, h: 9 };
  const out = {};
  S.build('hut', F, (g) => {
    hutBody(g, S, grp, out);
    crook(g, warp);
    // attached clutter that should not be instanced
    const R = rng(77);
    if (!g.lo) {
      // bench under the window, boots, tools leaning on the wall
      g.in(-2.6, 0, 4.05, 0, () => bench(g, 1.7, { wood: true, mat: 'timber_grey' }));
      g.in(3.9, 0, 4.1, 0.3, () => barrel(g, 0.42, 1.15, { water: true }));
      g.m('iron'); g.tube([[3.9, 3.6, 4.25], [3.9, 2.5, 4.2], [3.9, 1.3, 4.1]], 0.04, { seg: 5 });
      if (g.hi) {
        // spade, fork, broom against the front wall
        const tool = (x, k) => { const a = [x, 0, 4.0], b = [x + 0.1, 1.6, 3.68]; g.m('timber_fresh'); g.c(0.7); g.rod(a, b, 0.02, 0.02, 5); g.m(k === 2 ? 'straw_old' : 'iron'); g.c(1); if (k === 0) g.b(x - 0.11, 0, 3.97, x + 0.11, 0.3, 4.0, 0); else if (k === 1) for (let i = -1; i <= 2; i++) g.rod([x + i * 0.05 - 0.02, 0, 4.02], [x + i * 0.05 - 0.02, 0.3, 3.95], 0.008, 0.008, 3); else g.rev([[0.16, 0], [0.04, 0.45]], 7, { x, y: 0, z: 4.0 }); };
        tool(-4.1, 0); tool(-3.85, 2); tool(1.95, 1);
        // giant boots by the door
        for (const s of [0, 0.32]) { g.m('leather'); g.in(-1.25 + s, 0.43, 3.85, 0.2 - s, () => { g.b(-0.1, 0, -0.12, 0.1, 0.14, 0.3, 0.04); g.rev([[0.11, 0.05], [0.12, 0.5], [0.1, 0.5]], 8, { z: -0.02 }); }); }
        // hanging herbs & a string of onions under the eaves
        for (let i = 0; i < 6; i++) { const x = 4.62, z = -2.6 + i * 0.35; g.m('rope'); g.rod([x, 3.5, z], [x, 2.7, z], 0.01, 0.01, 3); for (let k = 0; k < 5; k++) { g.m('veg'); g.c(0.75, 0.55 - (i % 2) * 0.3, 0.3); g.ball(x + 0.03, 3.3 - k * 0.13, z + (k % 2 - 0.5) * 0.08, 0.06, 6); } }
        g.c(1);
      }
      // log store against the back wall
      g.in(-0.2, 0, -3.95, Math.PI, () => woodpile(g, 3.2, 1.5, 0.5));
      g.m('timber_dark'); for (const x of [-2, 1.6]) g.beam([x, -0.3, -4.5], [x, 2.1, -4.5], 0.12);
      g.m('shingle'); g.c(0.9); g.qo([-2.3, 2.1, -4.8], [1.9, 2.1, -4.8], [1.9, 2.7, -3.5], [-2.3, 2.7, -3.5], [0, 1, 0]); g.m('planks_dark'); g.qo([-2.3, 2.05, -4.8], [1.9, 2.05, -4.8], [1.9, 2.65, -3.5], [-2.3, 2.65, -3.5], [0, -1, 0]);
    }
  }, { lods: [90, 350, 3000] });
  S.buildings++;
  F.solid(-4.6, -2, -3.6, 4.6, 4, 3.6); F.solid(-4.6, 4, -2, 4.6, 6.5, 2); F.solid(-5.8, -2, -0.9, -4.5, 9, 1.7); F.solid(-1.9, 0, -4.3, 1.5, 1.5, -3.6);
  F.solid(-1.0, -1, 3.5, 1.6, 0.43, 4.0);
  S.smoke(F.w(...crookPt(out.chimney, warp)), { s: 1.0, k: 1.4, dark: 0.4 });
  (S.api.fires ||= []).push(F.w(-3.5, 1, 0.4));
  S.light(F.w(...out.lamp), { i: 12, r: 11, group: grp, glow: 0.9 });
  S.light(F.w(-2.6, 2.2, 4.6), { i: 7, r: 8, group: grp, glow: 0, flicker: 0.15 });
  S.light(F.w(2.9, 2.2, 4.6), { i: 6, r: 8, group: grp, glow: 0, flicker: 0.15 });
  S.light(F.w(5.6, 2.2, -0.6), { i: 5, r: 7, group: grp, glow: 0 });
  S.light(F.w(1.8, 2.2, -4.8), { i: 5, r: 7, group: grp, glow: 0 });
  S.occupy(F.x, F.z, 9);
  const door = F.w(0.3, 0, 6.2);
  S.place('hagrid_hut', hut.name, door, { door, inside: F.w(0, 0.45, 0), radius: 8, yaw: hut.yaw });
  S.renav('ext:hagrid_hut', door);
  ctx.interact.register({ id: 'grounds.hut_door', kind: 'door', position: F.w(0.3, 1.6, 3.6), radius: 1.2, prompt: '敲门 Knock', state: { open: false, locked: true }, tags: ['grounds'], actions: { use: () => { ctx.events.emit('audio:play', { name: 'knock', position: F.w(0.3, 1.6, 3.6) }); } } });

  // ---------------- yard ----------------
  const R = rng('hut-yard');
  const put = (n, x, z, yaw = 0, s = 1) => S.fput(F, n, x, z, yaw, s);
  // stone outbuilding (byre) behind-right of the hut, clear of the forest path
  const OB = F.sub(10.5, 0, -17, -0.5); OB.y = S.H(OB.x, OB.z); OB.tag = 'grounds:byre';
  const [olo] = OB.range(3, 2.5);
  S.build('byre', OB, (g) => {
    const w = 5.5, d = 4.2, H = 2.5;
    sides(g, w, d, (i, L) => {
      g.m('rubble_old'); g.shift(); g.c(0.95);
      const hs = i === 0 ? [hole(-0.6, 0, 1.5, 2.1, { door: true })] : i === 1 ? [hole(0, 1.2, 0.5, 0.6)] : [];
      if (g.lo) { wall(g, -L / 2, L / 2, olo - 1.5, H); return; }
      wall(g, -L / 2, L / 2, olo - 1.5, H, hs, 0.45);
      for (const h of hs) h.door ? doorIn(g, h, { depth: 0.3, trim: 'timber_dark', tw: 0.16, mat: 'planks_grey', step: false }) : windowIn(g, h, { depth: 0.3, trim: null, mat: 'window_dark' });
      if (i === 2 || i === 3) ivy(g, L * 0.2, 0, 3, 2.6);
    });
    gableRoof(g, w, d, H, 2.0, { mat: 'stoneflag', gable: 'rubble_old', over: 0.3, verge: 0.15, thick: 0.2, sag: 0.15, mossy: 0.8, ridge: 'trim_dark' });
    if (!g.lo) { g.in(1.6, 0, d / 2 + 0.35, 0, () => woodpile(g, 1.6, 1.3, 0.5)); }
  }, { lods: [70, 300, 1500] });
  OB.solid(-2.75, -2, -2.1, 2.75, 3.5, 2.1); S.buildings++; S.occupy(OB.x, OB.z, 5);

  // ground: trodden earth around the hut
  const PP = G.pumpkin_patch;
  const P = S.frame(PP.center[0], PP.center[1], PP.yaw, S.H(...PP.center));
  const gateL = [3, -8]; // gap on the north side of the patch (toward the hut)
  S.build('hut_yard', null, (g) => {
    patch(g, S, null, ...F.w2(0.5, 6.5), 5.5, 4.5, { mat: 'earth', seed: 1, lift: 0.05 });
    patch(g, S, null, ...F.w2(-8.5, -3), 4, 4.5, { mat: 'earth', seed: 2, lift: 0.05 });
    patch(g, S, null, ...OB.w2(0, 4), 4, 3, { mat: 'earth', seed: 3 });
    const pth = spline([F.w(-6.5, 0, 3), F.w(-8.5, 0, -4), F.w(-6, 0, -10), P.w(gateL[0], 0, gateL[1] - 1)], 10).map((p) => [p[0], p[2]]);
    track(g, S, pth, 1.6, { step: 1.5, taper: true, lift: 0.06 });
    track(g, S, spline([F.w(6, 0, -5), F.w(8, 0, -10), OB.w(-0.6, 0, 2.5)], 8).map((p) => [p[0], p[2]]), 1.4, { step: 1.5, taper: true });
    // flagstones to the door
    if (!g.lo) { const r = rng(5); for (let i = 0; i < 9; i++) { const p = F.w(0.3 + (r() - 0.5) * 0.5, 0, 5.0 + i * 0.85); g.m('fieldstone'); g.push(); g.transform([p[0], S.H(p[0], p[2]) - 0.1, p[2]], r() * 3); g.jit(0.15, 0.8); g.prism(Array.from({ length: 7 }, (_, k) => [Math.cos(k * 0.9) * r.range(0.35, 0.5), Math.sin(k * 0.9) * r.range(0.3, 0.42)]), 0, 0.17); g.pop(); } }
  }, { lods: [120, 500], ground: false, shadow: 0, opts: { castShadow: false } });

  // clutter
  put('stump', -8.3, -1.5, 1); put('logpile', -10.5, -5.5, 0.4); put('woodpile', -6.3, 2.6, Math.PI / 2 + 0.1);
  put('cart_logs', 13.5, -9.5, 2.2); put('barrow', -4.5, -9.5, 2.5);
  put('barrel', 5.2, 2.6); put('barrel', 5.3, 1.85, 1); put('barrel', 5.9, 2.3, 2, 0.9); put('crate', 5.3, -2.6, 0.2);
  S.fprop(F, 'crate', 5.3, 0.68, -2.6, 0.6, 0.7, { nocol: true });
  put('sacks', 6.5, -12.5, 1); put('bucket', 4.6, 4.6); put('bucket', -7.4, -0.6, 0, 1.2); put('trough', 7.5, -15.5, 1.2);
  put('pots', -4.3, 4.3, 0.4); put('haybale', 14.5, -14, 0.3); put('haybale', 15.2, -15.6, 1.2);
  put('pumpkin1', 2.4, 5.6, 0, 0.8); put('pumpkin0', 2.9, 6.1, 1, 0.6); put('gourd', -1.6, 5.0, 0, 0.8); put('pumpkin2', 7.5, 6.5, 0.5, 0.7);
  // fire pit with cauldron on a tripod
  const fire = F.w(-8.5, 0, 1.8); fire[1] = S.H(fire[0], fire[2]);
  S.chunk(fire[0], fire[2], (g) => {
    g.push(); g.translate(...fire);
    for (let i = 0; i < 9; i++) rock(g, Math.cos(i * 0.7) * 0.75, 0.05, Math.sin(i * 0.7) * 0.75, 0.2, 0.7, i);
    for (let i = 0; i < 4; i++) log(g, [Math.cos(i * 1.6) * 0.5, 0.08, Math.sin(i * 1.6) * 0.5], [0, 0.25, 0], 0.07);
    g.m('iron'); for (let i = 0; i < 3; i++) g.rod([Math.cos(i * 2.09) * 0.95, -0.1, Math.sin(i * 2.09) * 0.95], [0, 2.0, 0], 0.025, 0.02, 4);
    g.rod([0, 2.0, 0], [0, 1.0, 0], 0.012, 0.012, 3); cauldron(g, 0, 0.5, 0, 0.38);
    // chopping block scatter
    for (let i = 0; i < 6; i++) { const a = g.R() * 6; log(g, [1.5 + Math.cos(a) * 0.8, 0.08, -3 + Math.sin(a) * 0.8], [1.9 + Math.cos(a) * 0.8, 0.1, -3.2 + Math.sin(a) * 0.8], 0.09); }
    g.pop();
  }, 'small');
  // washing line
  { const a = F.w(-13, 0, -9), b = F.w(-17, 0, -14); a[1] = S.H(a[0], a[2]); b[1] = S.H(b[0], b[2]);
    if (S.clear(a[0], a[2]) > 1 && S.clear(b[0], b[2]) > 1) S.chunk(a[0], a[2], (g) => {
      g.m('timber_grey'); for (const p of [a, b]) g.beam([p[0], p[1] - 0.5, p[2]], [p[0], p[1] + 2.5, p[2]], 0.12);
      const at = (t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t) + 2.4 - Math.sin(t * Math.PI) * 0.3, lerp(a[2], b[2], t)];
      g.m('rope'); g.tube(Array.from({ length: 9 }, (_, i) => at(i / 8)), 0.012, { seg: 3 });
      const yaw = Math.atan2(-(b[2] - a[2]), b[0] - a[0]);
      [[0.2, 0.9, 1.1, [0.3, 0.22, 0.16]], [0.42, 1.1, 0.9, [0.55, 0.52, 0.45]], [0.63, 0.5, 0.7, [0.35, 0.12, 0.1]], [0.8, 0.7, 0.8, [0.2, 0.24, 0.3]]].forEach(([t, w, h, c], i) => {
        g.m('cloth'); g.c(...c); g.push(); g.transform(at(t), yaw);
        g.surf(g.hi ? 5 : 1, g.hi ? 5 : 1, (u, v) => [(u - 0.5) * w * (1 + (1 - v) * 0.1), -(1 - v) * h * (0.9 + 0.1 * Math.sin(u * 7 + i)), Math.sin(u * 10 + i) * 0.07 * (1.3 - v)], { pv: (u, v) => g.anim(AN.BANNER, i * 20 + 3, u * w, (1 - v) * 0.6), nfn: () => [0, 0, 1] });
        g.still(); g.pop();
      });
    }, 'small'); }
  // chicken run? a few shrubs and tufts soften the plinth
  for (let i = 0; i < 26; i++) { const a = R() * TAU, r = R.range(6.5, 16), x = Math.cos(a) * r * 1.1, z = Math.sin(a) * r; const [wx, wz] = F.w2(x, z); if (S.clear(wx, wz) < 1 || (Math.abs(x) < 6.5 && Math.abs(z) < 5.5) || (z > 3 && Math.abs(x) < 4)) continue; S.put(i % 5 === 0 ? 'bush' + (i % 3) : i % 7 === 0 ? 'fern' : 'tuft', wx, wz, R() * 6, i % 5 === 0 ? R.range(0.6, 1.1) : R.range(0.8, 1.4)); }
  for (const [x, z] of [[-4.8, 3.9], [4.8, 3.9], [4.9, -3.8], [-3, -4.2], [3.5, -4.1]]) put('tuft', x, z, x, 1.1);
  put('bush1', -5.6, -2.6, 0, 0.9); put('bush0', 4.2, -4.6, 1, 0.8);
  { const [x, z] = F.w2(3.4, 11); placeLamp(S, x, z, F.yaw - Math.PI / 2, 'woodlamp', { i: 7 }); }

  // ---------------- pumpkin patch ----------------
  const pw = PP.size[0] / 2, pd = PP.size[1] / 2;
  const corners = [[gateL[0] + 1.3, -pd], [pw, -pd], [pw, pd], [-pw, pd], [-pw, -pd], [gateL[0] - 1.3, -pd]].map(([x, z]) => P.w2(x, z));
  fence(S, corners, { h: 1.1, rails: 3, step: 2.2, rough: 1.6, round: true, broken: 0.08 });
  const giants = [[-4.5, 2.5, 1.25], [3.5, 3.8, 1.0], [-1, -3.5, 0.85], [5.8, -2.5, 0.7]];
  S.build('pumpkin_patch', P, (g) => {
    g.R = rng('pp');
    const r = g.R;
    // ridged soil
    g.m('soil'); g.c(1);
    const nu = g.hi ? 36 : 8, nv = g.hi ? 48 : 6;
    g.surf(nu, nv, (u, v) => { const x = lerp(-pw + 0.4, pw - 0.4, u), z = lerp(pd - 0.4, -pd + 0.4, v), e = Math.min(u, 1 - u, v, 1 - v); const ridge = g.hi ? 0.1 * Math.sin(z * 2.6) + 0.05 * noise2(x, z) : 0.03; return [x + noise2(z * 0.5, 1) * 0.3, P.g(x, z) + (e <= 0.001 ? -0.15 : 0.1 + ridge), z + noise2(x * 0.5, 7) * 0.3]; }, { uv: (u, v, p) => [p[0], -p[2]] });
    if (g.lo) return;
    // vines and leaves
    const nvine = g.hi ? 80 : 24;
    for (let i = 0; i < nvine; i++) {
      let x = r.range(-pw + 1.5, pw - 1.5), z = r.range(-pd + 1.5, pd - 1.5), a = r() * TAU; const pts = [];
      for (let k = 0; k < 7; k++) { pts.push([x, P.g(x, z) + 0.2, z]); a += r.range(-0.7, 0.7); x = clamp(x + Math.cos(a) * 0.6, -pw + 1, pw - 1); z = clamp(z + Math.sin(a) * 0.6, -pd + 1, pd - 1); }
      if (g.hi) { g.m('vc'); g.c(0.12, 0.16, 0.05); g.tube(pts, 0.025, { seg: 3 }); }
      g.m('leaf_pumpkin');
      for (let k = 1; k < 7; k++) { const p = pts[k], s = r.range(0.45, 0.8), hgt = r.range(0.15, 0.5), yaw = r() * TAU, ph = r(); const v = r.range(0.75, 1.1); g.c(v, v, v);
        g.leaf([p[0], p[1] + hgt * 0.5, p[2]], yaw, 0.5, s, s * 1.05, { shape: 2, droop: 1.0, n: g.hi ? 3 : 1, fold: 0.15, pv: (t, y) => g.anim(AN.CROP, ph, y - p[1] + 0.1, t) }); }
      g.still();
    }
    g.c(1);
    // scarecrow
    g.in(-6.5, P.g(-6.5, -4.5), -4.5, 0.6, () => {
      g.m('timber_grey'); g.beam([0, -0.4, 0], [0, 2.3, 0], 0.09); g.beam([-0.9, 1.75, 0], [0.9, 1.8, 0], 0.07);
      g.m('sack'); g.c(0.9); g.ball(0, 2.15, 0, 0.2, 10, 1.15);
      g.m('canvas_dirty'); g.c(0.55, 0.4, 0.35); g.rev([[0.42, 0.8], [0.33, 1.3], [0.3, 1.75], [0.1, 1.95]], g.seg(10, 5), { sz: 0.6, rfn: (a, t) => 1 + 0.1 * Math.sin(a * 5) * (1 - t) });
      g.tube([[-0.85, 1.72, 0], [0, 1.8, 0], [0.85, 1.76, 0]], (t) => 0.1 + 0.04 * Math.abs(t - 0.5), { seg: 6 });
      g.m('cloth'); g.c(0.12, 0.1, 0.09); g.rev([[0.42, 2.28], [0.2, 2.33], [0.14, 2.55], [0.02, 2.85]], g.seg(10, 5)); g.rev([[0.1, 2.27], [0.42, 2.28]], 8);
      if (g.hi) { g.m('straw'); g.c(1); for (const s of [-1, 1]) g.tube([[s * 0.85, 1.75, 0], [s * 1.05, 1.68, 0]], (t) => 0.05 + t * 0.06, { seg: 5 }); }
    });
  }, { lods: [70, 260, 900], ground: false, shadow: 80 });
  for (const [x, z, s] of giants) { S.fput(P, 'pumpkin2', x, z, R() * 6, s, { sink: 0.1 }); }
  const placed = giants.map(([x, z, s]) => [x, z, s * 1.3]);
  for (let i = 0, n = 0; i < 300 && n < 46; i++) {
    const x = R.range(-pw + 1, pw - 1), z = R.range(-pd + 1, pd - 1), s = R.range(0.45, 1.15);
    if (placed.some((p) => Math.hypot(p[0] - x, p[1] - z) < p[2] + s * 0.5 + 0.2) || (Math.abs(x - gateL[0]) < 1.2 && z < -4)) continue;
    placed.push([x, z, s * 0.5]); n++;
    S.fprop(P, R() < 0.12 ? 'gourd' : R() < 0.5 ? 'pumpkin0' : 'pumpkin1', x, P.g(x, z) + 0.08, z, R() * 6, s);
  }
  { const a = P.w(gateL[0] - 1.3, 0, -pd), b = P.w(gateL[0] + 1.3, 0, -pd); a[1] = S.H(a[0], a[2]); b[1] = S.H(b[0], b[2]); S.chunk(a[0], a[2], (g) => fieldGate(g, a, b, 1.9, 1.1), 'small'); }
  S.place('pumpkin_patch', PP.name, P.w(gateL[0], 0, -pd + 2), { radius: 10 });
  S.occupy(P.x, P.z, 12);

  // ---------------- paddock ----------------
  const PD = G.paddock;
  if (PD) {
    const Q = S.frame(PD.center[0], PD.center[1], PD.yaw, S.H(...PD.center)), hw = PD.size[0] / 2, hd = PD.size[1] / 2;
    // gates where paths and nav links arrive
    const gatesAt = [];
    const consider = (x, z) => { const [lx, lz] = Q.l(x, z); if (Math.abs(lx) / hw > Math.abs(lz) / hd) gatesAt.push([Math.sign(lx) * hw, clamp(lz, -hd + 4, hd - 4), 'x']); else gatesAt.push([clamp(lx, -hw + 4, hw - 4), Math.sign(lz) * hd, 'z']); };
    for (const p of S.plan.paths) for (const e of [p.samples[0], p.samples[p.samples.length - 1]]) if (Math.hypot(e[0] - Q.x, e[2] - Q.z) < 60) consider(e[0], e[2]);
    const c = 4, loop = [[-hw + c, -hd], [hw - c, -hd], [hw, -hd + c], [hw, hd - c], [hw - c, hd], [-hw + c, hd], [-hw, hd - c], [-hw, -hd + c], [-hw + c, -hd]].map(([x, z]) => Q.w2(x, z));
    const inGap = (x, z) => { const [lx, lz] = Q.l(x, z); return gatesAt.some((q) => Math.hypot(q[0] - lx, q[1] - lz) < 2.6); };
    fence(S, loop, { h: 1.5, rails: 3, step: 3, gap: inGap, rough: 1.2, pw: 0.18, rh: 0.16, far: true, mat: 'timber_grey' });
    for (const q of gatesAt) {
      const o = q[2] === 'x' ? [0, 2.2] : [2.2, 0];
      const a = Q.w(q[0] - o[0], 0, q[1] - o[1]), b = Q.w(q[0] + o[0], 0, q[1] + o[1]); a[1] = S.H(a[0], a[2]); b[1] = S.H(b[0], b[2]);
      S.chunk(a[0], a[2], (g) => fieldGate(g, a, b, (q[1] > 0 || q[0] > 0 ? 1 : -1) * 1.7, 1.45), 'small');
    }
    // open field shelter on the west side
    const SH = Q.sub(-hw + 6, 0, -6, Math.PI / 2); SH.y = S.H(SH.x, SH.z); SH.tag = 'grounds:shelter';
    S.build('paddock_shelter', SH, (g) => {
      const w = 10, d = 5;
      g.m('timber_grey');
      for (let i = 0; i <= 4; i++) { const x = -w / 2 + (i * w) / 4; g.jit(0.1, 0.85); g.beam([x, -1, d / 2], [x, 3.6, d / 2], 0.22, 0.22, { rough: 1 }); g.beam([x, -1, -d / 2], [x, 2.7, -d / 2], 0.22); if (g.hi) { g.beam([x, 2.75, -d / 2 - 0.4], [x, 3.72, d / 2 + 0.5], 0.12, 0.18); if (i < 4) g.beam([x, 2.9, d / 2], [x + 0.7, 3.55, d / 2], 0.1); if (i > 0) g.beam([x, 2.9, d / 2], [x - 0.7, 3.55, d / 2], 0.1); } }
      g.beam([-w / 2 - 0.3, 3.6, d / 2], [w / 2 + 0.3, 3.6, d / 2], 0.2, 0.22);
      g.m('boards_grey'); g.c(0.9);
      g.b(-w / 2, -0.5, -d / 2 - 0.16, w / 2, 2.8, -d / 2 - 0.1, 0);
      for (const s of [-1, 1]) { g.push(); g.transform([s * (w / 2 + 0.12), 0, 0], -Math.PI / 2); g.slab([[-d / 2, -0.5], [d / 2, -0.5], [d / 2, 3.6], [-d / 2, 2.75]], -0.03, 0.03); g.pop(); }
      g.m('shingle'); g.c(0.9);
      const A = [-w / 2 - 0.4, 2.85, -d / 2 - 0.5], B = [w / 2 + 0.4, 2.85, -d / 2 - 0.5], C = [w / 2 + 0.4, 3.92, d / 2 + 0.6], D = [-w / 2 - 0.4, 3.92, d / 2 + 0.6];
      g.surf(g.hi ? 8 : 1, 2, (u, v) => [lerp(B[0], A[0], u), lerp(A[1], C[1], v) - Math.sin(u * Math.PI) * 0.08, lerp(A[2], C[2], v)]);
      g.m('planks_dark'); g.ao(0.6); g.qo(add(A, [0, -0.06, 0]), add(B, [0, -0.06, 0]), add(C, [0, -0.06, 0]), add(D, [0, -0.06, 0]), [0, -1, 0]); g.ao(1);
      g.m('straw_old'); g.surf(6, 4, (u, v) => { const x = lerp(-w / 2, w / 2, u), z = lerp(d / 2 + 1.5, -d / 2, v); return [x, SH.g(x, z) + (v === 0 || u === 0 || u === 1 ? -0.1 : 0.08), z]; });
      // hay rack
      if (!g.lo) { g.m('timber'); for (let x = -3; x <= 3; x += 0.3) g.beam([x, 1.0, -d / 2 + 0.1], [x, 1.9, -d / 2 + 0.7], 0.04, 0.04, { ch: 0 }); g.beam([-3.1, 1.9, -d / 2 + 0.7], [3.1, 1.9, -d / 2 + 0.7], 0.08); g.m('straw'); g.b(-3, 1.3, -d / 2, 3, 1.9, -d / 2 + 0.45, 0.1); }
    }, { lods: [80, 300, 1500] });
    SH.solid(-5, -1, -2.7, 5, 3, -2.4); SH.solid(-5.2, -1, -2.5, -5, 3, 2.5); SH.solid(5, -1, -2.5, 5.2, 3, 2.5); S.buildings++;
    S.fput(Q, 'trough', -hw + 12, 8, 1.4); S.fput(Q, 'trough', 10, hd - 4, 0.1); S.fput(Q, 'haybale', -hw + 4, 4, 0.3); S.fput(Q, 'haybale', -hw + 5.5, 5.2, 1.1); S.fput(Q, 'haybale', -hw + 3.5, 6.5, 2); S.fput(Q, 'haystack', -hw + 5, -17, 0);
    S.fput(Q, 'bucket', -hw + 10, 9.5); S.fput(Q, 'cart_hay', hw - 8, -hd + 6, 2.4);
    S.build('paddock_ground', null, (g) => { patch(g, S, null, ...SH.w2(0, 6), 9, 7, { seed: 8, lift: 0.05, n: g.hi ? 24 : 10 }); for (const q of gatesAt) patch(g, S, null, ...Q.w2(q[0] * 0.93, q[1] * 0.93), 5, 5, { seed: q[0], lift: 0.05 }); patch(g, S, null, ...Q.w2(10, hd - 4.5), 3.5, 2.5, { seed: 4 }); }, { lods: [150, 600], ground: false, opts: { castShadow: false } });
    // tethering posts
    S.chunk(Q.x, Q.z, (g) => { for (let i = 0; i < 6; i++) { const p = Q.w(-12 + i * 5, 0, hd - 9 - (i % 2)); p[1] = S.H(p[0], p[2]); g.m('timber_grey'); g.jit(0.1, 0.8); g.beam([p[0], p[1] - 0.5, p[2]], [p[0] + 0.05, p[1] + 1.1, p[2]], 0.16); if (g.hi) { g.m('iron'); g.torus(p[0] + 0.04, p[1] + 0.95, p[2], 0.13, 0.02, 8, 3); } } }, 'small');
    S.place('paddock', PD.name, Q.w(0, 0, 0), { radius: 30, gates: gatesAt.map((q) => Q.w(q[0], Q.g(q[0], q[1]), q[1])) });
    S.view('paddock', Q.w(hw + 6, Q.g(hw + 6, -hd - 6) + 5, -hd - 6), Q.w(-10, 1, 0), 60);
  }

  S.view('hut', F.w(-10, 2.6, 19), F.w(-1, 5, 0), 58);
  S.view('hut_close', F.w(-3.5, 1.8, 9.5), F.w(0, 2.4, 3), 60);
  S.view('hut_back', P.w(-14, 5, 13), F.w(0, 2.5, -6), 55);
  S.view('hut_far', F.w(30, 28, 75), F.w(0, 2, -8), 50);
}
