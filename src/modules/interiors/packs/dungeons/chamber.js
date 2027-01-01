// The Chamber of Secrets: reached only through the pipe in Myrtle's bathroom.
import { defineMat } from '../../lib.js';
import { PI, TAU, lerp, curve, put, smooth, limb, ring, cue, opening, shift } from './common.js';
import { pier, respond, arcade, vaultGrid, buildVault, damp } from './dress.js';
import { brazier, skullPile } from './crypt.js';
import { serpentHead as head, serpentBody, colossalFace } from './carve.js';
import { boneGeo } from './props.js';

defineMat('dungeons_pool', null, [0.004, 0.007, 0.007], { rough: 0.12, spec: 0.35 });
defineMat('dungeons_jade', 'trim', [0.085, 0.1, 0.095], { rough: 0.6, macro: 0.8, size: 3, bump: 1 });
defineMat('dungeons_face', 'trim', [0.1, 0.115, 0.11], { rough: 0.75, macro: 0.6, size: 6, bump: 0.35 });
defineMat('dungeons_emerald', null, [0, 0, 0], { mode: 'glow', emit: 2.5 });

const GREEN = [0.45, 0.8, 0.62];
const XS = [-12, -5.5, 5.5, 12], ZS = Array.from({ length: 12 }, (_, i) => -55 + i * 10);
const V = vaultGrid(XS, ZS, 14, 6, 0.6);

/** Pillar wound with a serpent, crowned by a great carved head that leans out over the causeway (+Z). */
function serpentPier(g) {
  pier(g, 0, 0, 0.95, 14, { cap: 1.3, shafts: false, mat: 'dungeons_trim', shaft: 'dungeons_stone', seg: 16 });
  g.m('dungeons_jade');
  const n = 200, turns = 1.75, path = curve(n, (t) => { const a = PI / 2 - (1 - t) * turns * TAU, r = 1.15 + (t > 0.88 ? (t - 0.88) * 4 : 0); return [Math.cos(a) * r, lerp(0.9, 7.6, t), Math.sin(a) * r]; });
  const tail = smooth([path[n - 12], path[n - 6], path[n], [0.5, 8.2, 1.9], [0.2, 8.9, 2.1], [0, 9.15, 2.3]], 6);
  path.length = n - 12; path.push(...tail);
  serpentBody(g, path, 0, 0, { rf: (t) => 0.1 + 0.32 * Math.min(1, t * 2.5), rings: 420, spine: 40, out: (p) => { const l = Math.hypot(p[0], p[2]) || 1; return [p[0] / l, 0.3, p[2] / l]; } });
  g.in(0, 9.2, 2.6, [0.4, 0, 0], () => head(g, 1.6));
  // a second head thrusting from the pier lower down
  g.tube(curve(8, (t) => [0, 3.2 + t * 0.7 + Math.sin(t * PI) * 0.2, 0.5 + t * 1.3]), (t) => lerp(0.5, 0.33, t), { seg: 10 });
  g.in(0, 3.9, 2.0, [0.15, 0, 0], () => head(g, 1.25));
  // a third rising from the pool behind
  serpentBody(g, smooth([[0, 0, -2.6], [0.5, 1.2, -2.4], [-0.3, 2.6, -2.2], [0, 3.6, -2.6]], 6), 0.4, 0.28, { rings: 60 });
  g.in(0, 3.75, -2.8, [0.2, PI, 0], () => head(g, 1.0));
}

function build(R) {
  R.nodes.forEach((n, i) => { if (n.z < -42) R.node(0, -42, i); });
  R.spawn(0, 44, PI);
  R.view([0.8, 2.4, 21], [0, 6.5, -50], 68);
  R.view([-1.5, 2.2, -24], [0, 9, -52], 68);
  R.view([-1, 2.5, 0], [3.5, 6.5, -6], 70);

  const piers = ZS.slice(1, -1).filter((z) => z > -40);
  for (const z of piers) for (const s of [-1, 1]) R.post(s * 5.5, z, 1.35, 14, { walk: false });
  R.solid(0, -50.3, 14, 9.4, 16, 0, { walk: false });
  for (const s of [-1, 1]) { R.post(s * 8.6, -50, 1, 10, { walk: false }); R.solid(s * 11.6, 0, 0.8, 110, 14, 0, { walk: false, shadow: false }); }

  R.geo((g, rnd) => {
    buildVault(g, V, { n: 5, rw: 0.5, aw: 1.1, ad: 0.7, tint: [0.6, 0.7, 0.65] });
    for (const z of piers) for (const s of [-1, 1]) put(g, 'chamber_pier', serpentPier, s * 5.5, 0, z, -s * PI / 2);
    // causeway kerbs and black pools
    for (const s of [-1, 1]) {
      g.m('dungeons_pool').hrect(Math.min(s * 4.2, s * 12), -55, Math.max(s * 4.2, s * 12), 55, 0.03);
      g.m('dungeons_trim');
      for (let z = -55; z < 55; z += 2.5) { g.jit(0.2); g.bmm(s * 4.2 - 0.25, 0, z + 0.02, s * 4.2 + 0.25, 0.14, z + 2.48, 0.03, { skip: 'y' }); }
      g.c(1);
      // blind arcade along the outer walls
      g.in(s * 12, 0, 0, -s * PI / 2, () => {
        const ops = []; for (let i = 0; i < 11; i++) ops.push({ x: -50 + i * 10, w: 5.5, h: 11, shape: 'gothic', rise: 3.5 });
        arcade(g, -55, 55, 14.5, 0.8, ops, { back: 'dungeons_stone', backTint: [0.4, 0.45, 0.42], mw: 0.5, md: 0.25, ends: false, capTop: false });
        for (let i = 1; i < 11; i++) respond(g, -55 + i * 10, 1.4, 1.2, 14, { cap: 0.9 });
      });
    }
    // colossus on a stepped plinth
    g.m('dungeons_trim');
    for (let i = 0; i < 4; i++) g.bmm(-7 + i * 0.5, i * 0.35, -55, 7 - i * 0.5, (i + 1) * 0.35, -45.5 - i * 0.5, 0.05, { skip: 'y' });
    g.in(0, 12.6, -53.4, [0.06, 0, 0], () => colossalFace(g), 1.05);
    for (const s of [-1, 1]) { g.m('dungeons_jade'); serpentBody(g, smooth([[s * 8.6, 0, -50], [s * 9.2, 3, -49], [s * 8.4, 6, -50], [s * 9, 9, -49.5], [s * 8.4, 10.5, -48.6]], 8), 0.9, 0.55, { seg: 12, rings: 120 }); g.in(s * 8.2, 10.7, -48.2, [0.3, -s * 0.5, 0], () => head(g, 2.2)); }
    g.in(0, 0, -55, 0, () => { const pts = shift(opening('gothic', 17, 18.5, 10, 7), 0, 0); g.m('dungeons_trim').archMould(pts, 'archivolt', 1.2, 0.8, 0); g.m('dungeons_carve').c(0.6).fill(pts, 0.02); g.c(1); });
    // round serpent door at the entrance end
    g.in(0, 0, 55, PI, () => {
      g.m('dungeons_trim'); g.in(0, 4, 0.2, [PI / 2, 0, 0], () => { g.lathe([[3.6, -0.2], [3.6, 0.5], [4.0, 0.7], [4.5, 0.5], [4.6, -0.2]], { seg: 48 }); g.m('dungeons_carve').c(0.7).disc(0, 0.1, 0, 3.65, 40); g.c(1); });
      g.m('dungeons_jade');
      for (const k of [-1, 1]) { limb(g, curve(12, (t) => [k * (0.5 + 1.3 * Math.sin(t * 7)), 1.0 + t * 5.2, 0.45]), 0.08, 0.3, 8, 3); g.in(k * (0.5 + 1.3 * Math.sin(7)), 6.3, 0.5, [-0.3, -k * 0.9, 0], () => head(g, 0.7)); }
      ring(g, 0, 4, 0.5, 3.3, 0.12, 40, 6);
      g.m('dungeons_trim'); const arch = shift(opening('gothic', 10.5, 13, 10, 5), 0, 0); g.archMould(arch, 'archivolt', 1.0, 0.8, 0);
      g.m('dungeons_stone').c(0.55).fill(arch, 0.02); g.c(1);
      for (const k of [-1, 1]) { respond(g, k * 8.5, 1.6, 1.0, 14, { cap: 0.9 }); }
    });
    // scattered bones
    for (let i = 0; i < 70; i++) { const z = 30 + rnd() * 23, x = (rnd() - 0.5) * 7; g.in(x, 0.02, z, rnd() * 6, () => boneGeo(g, 0.2 + rnd() * 0.25, 0.014, true)); }
  });

  for (let i = 0; i < piers.length; i++) {
    const z = piers[i];
    for (const s of [-1, 1]) {
      if ((i + (s > 0 ? 1 : 0)) % 2 === 0) { const l = brazier(R, s * 3.4, z + 5, { ghost: true, color: GREEN, s: 1.5, light: 50, r: 16 }); l.far = 120; l.size = 1; }
      else R.light(s * 9, 4, z + 5, { i: 40, r: 14, color: [0.3, 0.6, 0.6], mode: 'always', flicker: 0.05, vol: 0.6, far: 120, size: 1.5 });
    }
    R.light(0, 12, z + 5, { i: 25, r: 16, color: [0.4, 0.6, 0.55], mode: 'always', flicker: 0, size: 2, vol: 0.8, far: 140 });
  }
  for (const s of [-1, 1]) { brazier(R, s * 3.3, -42, { ghost: true, color: GREEN, s: 2, light: 160, r: 26 }); R.light(s * 6, s > 0 ? 6 : 13, -44, { i: s > 0 ? 220 : 90, r: 24, color: GREEN, mode: 'always', flicker: 0.04, size: 1, far: 160, vol: 0.3 }); }
  R.light(0, 9, -51, { i: 12, r: 5, color: [0.3, 1, 0.5], mode: 'always', flicker: 0.1, far: 160, vol: 0.6 });
  R.light(0, 5, 50, { i: 50, r: 16, color: GREEN, mode: 'always', flicker: 0.05 });
  for (const s of [-1, 1]) { skullPile(R, s * 6.5, 53.5, 0.9); brazier(R, s * 3.3, 51, { ghost: true, color: GREEN, s: 1.3, light: 25, r: 12 }); R.solid(s * 8.5, 54.5, 1.8, 1.2, 14, 0, { walk: false }); }
  if (!R.dry) {
    for (let z = -45; z < 55; z += 20) R.fx.mist(0, 0.5, z, 24, 26, [0.3, 0.6, 0.45], 0.35);
    for (const z of [-30, -10, 10]) R.fx.shaft([0, 19, z], [1.6, 0, 0], [0, 0, 1.6], [1.5, -19, 2], { kind: 'beam', color: GREEN, a: 0.6, minK: 1, layers: 6, spread: 1.8 });
    for (const s of [-1, 1]) R.at(s * 11.1, 0, 0, -s * PI / 2, () => damp(R, -50, 50, 12, 14, R.sub('damp' + s)));
  }
  const q = cue(R, 0, 1.5, 53.5);
  const leave = (c, st, W) => {
    try {
      const G = W.ctx?.services.get('gameplay'); if (!G?.teleport) return false;
      q.sound('secret_open', 0.8); q.sound('wings', 0.8);
      if (G.teleport('myrtle_bathroom', { fade: true }) === false) return false;
      W.ctx.events.emit('passage:used', { id: 'passage_chamber', from: 'chamber_of_secrets', to: 'myrtle_bathroom' });
    } catch { return false; }
  };
  R.use(0, 1.5, 53.6, '返回盥洗室 Return to the bathroom', leave, { id: 'exit', kind: 'secret', r: 2.2, actions: { open: leave } });
}

export const chamberDef = {
  style: { wall: 'dungeons_stone', trim: 'dungeons_trim', floor: 'dungeons_floor', floorTint: [0.8, 0.8, 0.8], ceiling: 'custom', ceilAt: V.at, shafts: false, plinth: false, cornice: false },
  look: { min: 0.6, bounce: [0.006, 0.014, 0.01], base: [0.002, 0.005, 0.004], fill: [0.002, 0.006, 0.004], damp: 0.6, grime: 1, haze: 0.018, topFall: 0.5 },
  reroute: true, fixtures: false, ownSpawn: true, build,
};
