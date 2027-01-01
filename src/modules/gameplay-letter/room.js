// The modern room: an ordinary, slightly tired one-room flat.
import { Geo, curve, rrect } from './geo.js';
import { K } from './propShader.js';
import { FLOOR as Y0, ROOM, WIN, DESK } from './layout.js';
import { rng, PI, TAU, lerp, clamp, sat, smooth, add, sub, mul, mad, norm, cross, mix3, M, noise2, col, len } from './util.js';

const CH = { lamp: 1 / 8, screen: 2 / 8, misc: 3 / 8, lantern: 4 / 8, always: 5 / 8, x: 6 / 8 };

export function buildRoom(A) {
  const R = rng(2024);
  const g = new Geo(60000);      // static shell + furniture
  const { x0, x1, z0, z1, h: H, wall: T } = ROOM;
  const info = { colliders: [] };
  let grp = 0;
  const G = (n, sway = 0) => { grp = n; g.aux2(n / 8, sway); };
  const mat = (geo, k, c, r = 0.6, m = 0, o = {}) => { geo.mat(k, c, r, m, o.e || 0); geo.aux(o.ch || 0, o.wet || 0, o.tr || 0, o.seed ?? R()); geo.ao(o.ao ?? 1); geo.uvOff = [R() * 10, R() * 10]; return geo; };
  const m = (k, c, r, me, o) => mat(g, k, c, r, me, o);
  const jit = (a = 0.05) => (R() - 0.5) * 2 * a;
  const solid = (ax, az, bx, bz) => info.colliders.push([Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz)]);

  // ================================================================ shell
  const WALL = '#a9aaa4', CEIL = '#b4b4ae';
  const wy0 = Y0 + WIN.y0, wy1 = Y0 + WIN.y1, top = Y0 + H;
  G(3); m(K.planks, '#8a7560', 0.42);
  { // planks run along Z
    const i = g.v(x0, Y0, z1, 0, 1, 0, z1, x0); g.v(x1, Y0, z1, 0, 1, 0, z1, x1); g.v(x1, Y0, z0, 0, 1, 0, z0, x1); g.v(x0, Y0, z0, 0, 1, 0, z0, x0); g.qi(i, i + 1, i + 2, i + 3);
  }
  G(1); m(K.plaster, CEIL, 0.9, 0, { seed: 0.6 });
  g.quad([x0, top, z0], [x1, top, z0], [x1, top, z1], [x0, top, z1], [x0, z0, x1, z1]);
  G(0); m(K.plaster, WALL, 0.88, 0, { seed: 0.8 });
  const wallQ = (a, b, c, d, u0, u1, v0, v1) => g.quad(a, b, c, d, [u0, v0, u1, v1]);
  // -Z wall with opening
  const wz = (ax, bx, ay, by) => wallQ([ax, ay, z0], [bx, ay, z0], [bx, by, z0], [ax, by, z0], ax, bx, ay, by);
  wz(x0, WIN.x0, Y0, top); wz(WIN.x1, x1, Y0, top); wz(WIN.x0, WIN.x1, Y0, wy0); wz(WIN.x0, WIN.x1, wy1, top);
  wallQ([x1, Y0, z1], [x0, Y0, z1], [x0, top, z1], [x1, top, z1], 0, 4, Y0, top);           // +Z
  wallQ([x0, Y0, z1], [x0, Y0, z0], [x0, top, z0], [x0, top, z1], 5, 9.6, Y0, top);         // -X
  m(K.plaster, '#9fa3a2', 0.88, 0, { seed: 0.5 });
  wallQ([x1, Y0, z0], [x1, Y0, z1], [x1, top, z1], [x1, top, z0], 11, 15.6, Y0, top);       // +X

  // window reveal
  m(K.plaster, '#a3a49e', 0.85, 0, { seed: 0.3 });
  const gz = WIN.gz;
  g.quad([WIN.x0, wy0, z0], [WIN.x0, wy0, gz], [WIN.x0, wy1, gz], [WIN.x0, wy1, z0]);
  g.quad([WIN.x1, wy0, gz], [WIN.x1, wy0, z0], [WIN.x1, wy1, z0], [WIN.x1, wy1, gz]);
  g.quad([WIN.x0, wy1, gz], [WIN.x1, wy1, gz], [WIN.x1, wy1, z0], [WIN.x0, wy1, z0]);
  // inner sill board
  m(K.paint, '#c4c2ba', 0.4);
  g.rbox((WIN.x0 + WIN.x1) / 2, wy0 - 0.015, (z0 + gz) / 2 + 0.1, WIN.x1 - WIN.x0 + 0.1, 0.03, z0 - gz + 0.22, 0.006);
  for (const x of [WIN.x0 + 0.2, WIN.x1 - 0.2]) g.rbox(x, wy0 - 0.07, z0 + 0.06, 0.03, 0.08, 0.12, 0.006);

  // skirting
  m(K.paint, '#b9b7ae', 0.45);
  const sk = (cx, cz, sx, sz) => g.blk(cx, Y0, cz, sx, 0.09, sz, 0.004, 1);
  sk(0, z0 + 0.008, 4, 0.016); sk(0, z1 - 0.008, 4, 0.016); sk(x0 + 0.008, (z0 + z1) / 2, 0.016, 4.6); sk(x1 - 0.008, (z0 + z1) / 2, 0.016, 4.6);

  // ================================================================ exterior ledge & facade
  G(4);
  const ez = z0 - T;
  m(K.concrete, '#6d6e6c', 0.8, 0, { wet: 1 });
  g.rbox((WIN.x0 + WIN.x1) / 2, wy0 - 0.065, ez - 0.1, WIN.x1 - WIN.x0 + 0.3, 0.06, 0.46, 0.01); // deep outer ledge, top at wy0-0.035
  g.quad([-6, Y0 - 8, ez - 0.001], [-6, wy0 - 0.09, ez - 0.001], [6, wy0 - 0.09, ez - 0.001], [6, Y0 - 8, ez - 0.001]);
  g.rbox((WIN.x0 + WIN.x1) / 2, wy0 - 0.02, (gz + ez) / 2 - 0.01, WIN.x1 - WIN.x0, 0.03, gz - ez + 0.02, 0.004);
  m(K.concrete, '#5e5c58', 0.85, 0, { wet: 0.8 });
  // outer reveal
  g.quad([WIN.x0, wy0, gz], [WIN.x0, wy0, ez], [WIN.x0, wy1, ez], [WIN.x0, wy1, gz]);
  g.quad([WIN.x1, wy0, ez], [WIN.x1, wy0, gz], [WIN.x1, wy1, gz], [WIN.x1, wy1, ez]);
  g.quad([WIN.x0, wy1, ez], [WIN.x1, wy1, ez], [WIN.x1, wy1, gz], [WIN.x0, wy1, gz]);
  // drainpipe and railing
  m(K.metal, '#4a4c4e', 0.5, 0.6, { wet: 1 });
  g.rod([WIN.x1 + 0.75, Y0 - 5, ez - 0.1], [WIN.x1 + 0.75, Y0 + 8, ez - 0.1], 0.05, 12);
  for (let i = -1; i < 3; i++) g.cyl(WIN.x1 + 0.75, Y0 + i * 1.5, ez - 0.1, 0.058, 0.05, 12);
  m(K.metal, '#2c2e30', 0.5, 0.7, { wet: 0.6 });
  { // low guard rail on the left half of the ledge
    const rz = ez - 0.3, ry = wy0 - 0.035;
    g.rod([WIN.x0 - 0.1, ry + 0.22, rz], [WIN.split - 0.1, ry + 0.22, rz], 0.01, 8);
    for (let i = 0; i <= 6; i++) { const x = lerp(WIN.x0 - 0.1, WIN.split - 0.1, i / 6); g.rod([x, ry, rz], [x, ry + 0.22, rz], 0.006, 6); }
  }
  // an abandoned flower pot on the ledge
  m(K.concrete, '#7a5a48', 0.8, 0, { wet: 1 });
  g.lathe([[0, 0], [0.06, 0], [0.085, 0.13], [0.095, 0.13], [0.095, 0.16], [0.08, 0.16], [0.075, 0.13], [0, 0.13]], 18, { x: WIN.x0 + 0.15, y: wy0 - 0.035, z: ez - 0.15 });

  // ================================================================ window frame
  G(0);
  const FR = '#b8b8b2';
  m(K.paint, FR, 0.4);
  const fw = 0.05, fd = 0.07, wcx = (WIN.x0 + WIN.x1) / 2, wcy = (wy0 + wy1) / 2, ww = WIN.x1 - WIN.x0, wh = wy1 - wy0;
  g.rbox(wcx, wy0 + 0.004, gz, ww, 0.012, fd, 0.004); g.rbox(wcx, wy1 - fw / 2, gz, ww, fw, fd, 0.006);
  g.rbox(WIN.x0 + fw / 2, wcy, gz, fw, wh, fd, 0.006); g.rbox(WIN.x1 - fw / 2, wcy, gz, fw, wh, fd, 0.006);
  g.rbox(WIN.split, wcy, gz, 0.06, wh, fd, 0.006);
  const sash = (geo, ax, bx, ay, by, z, handle) => {
    mat(geo, K.paint, FR, 0.4); geo.aux2(0, 0);
    const s = 0.055, d = 0.045, cx = (ax + bx) / 2, cy = (ay + by) / 2;
    geo.rbox(cx, ay + s / 2, z, bx - ax, s, d, 0.008); geo.rbox(cx, by - s / 2, z, bx - ax, s, d, 0.008);
    geo.rbox(ax + s / 2, cy, z, s, by - ay, d, 0.008); geo.rbox(bx - s / 2, cy, z, s, by - ay, d, 0.008);
    geo.rbox(cx, lerp(ay, by, 0.72), z, bx - ax - s, 0.028, 0.03, 0.006);
    mat(geo, K.flat, '#1c1c1c', 0.7);
    geo.box(cx, ay + s + 0.003, z, bx - ax - 2 * s, 0.006, 0.02); geo.box(cx, by - s - 0.003, z, bx - ax - 2 * s, 0.006, 0.02);
    if (handle) {
      mat(geo, K.metal, '#a8a8a4', 0.35, 1);
      const hx = ax + s / 2, hy = lerp(ay, by, 0.42);
      geo.rbox(hx, hy, z + d / 2 + 0.006, 0.03, 0.07, 0.012, 0.005);
      geo.rod([hx, hy, z + d / 2], [hx, hy, z + d / 2 + 0.045], 0.009, 10);
      geo.rbox(hx, hy - 0.05, z + d / 2 + 0.045, 0.02, 0.12, 0.016, 0.007);
    }
    return [ax + s, ay + s, bx - s, by - s, z];
  };
  info.glassFixed = sash(g, WIN.x0 + fw - 0.01, WIN.split - 0.02, wy0 + 0.008, wy1 - fw + 0.01, gz + 0.01, false);
  // operable sash, hinged on the right jamb, built in hinge space
  const sg = new Geo(2000);
  const hx = WIN.x1 - fw + 0.01, sw = hx - (WIN.split + 0.02);
  info.glassSash = sash(sg, -sw, 0, wy0 + 0.012, wy1 - fw + 0.01, 0, true);
  info.hinge = [hx, 0, gz + 0.03];
  info.sash = sg;

  // radiator under the window
  G(2); m(K.paint, '#b5b4ac', 0.45);
  for (let i = 0; i < 16; i++) { const x = WIN.x0 + 0.25 + i * 0.065; g.rbox(x, Y0 + 0.45, z0 + 0.07, 0.045, 0.55, 0.08, 0.015, 2); }
  g.rod([WIN.x0 + 0.2, Y0 + 0.68, z0 + 0.07], [WIN.x0 + 1.28, Y0 + 0.68, z0 + 0.07], 0.018); g.rod([WIN.x0 + 0.2, Y0 + 0.22, z0 + 0.07], [WIN.x0 + 1.28, Y0 + 0.22, z0 + 0.07], 0.018);
  g.tube(curve([[WIN.x0 + 1.28, Y0 + 0.68, z0 + 0.07], [WIN.x0 + 1.36, Y0 + 0.68, z0 + 0.07], [WIN.x0 + 1.38, Y0 + 0.6, z0 + 0.07], [WIN.x0 + 1.38, Y0, z0 + 0.07]], 10), 0.012);
  m(K.metal, '#8a8478', 0.4, 1); g.cyl(WIN.x0 + 1.38, Y0 + 0.5, z0 + 0.07, 0.025, 0.05, 12, 0.005);

  // curtains
  G(0);
  m(K.metal, '#3a3a3a', 0.4, 0.8);
  g.rod([WIN.x0 - 0.45, wy1 + 0.16, z0 + 0.1], [WIN.x1 + 0.45, wy1 + 0.16, z0 + 0.1], 0.012, 10);
  for (const s of [-1, 1]) g.ball(s < 0 ? WIN.x0 - 0.46 : WIN.x1 + 0.46, wy1 + 0.16, z0 + 0.1, 0.022, 10);
  const curtain = (cx, w, seed) => {
    m(K.curtain, '#7d8285', 0.95, 0, { tr: 0.5 });
    const yT = wy1 + 0.15, yB = Y0 + 0.04, folds = 7;
    g.patch(56, 28, (u, v) => {
      const y = lerp(yB, yT, v), hang = 1 - v;
      const ph = u * folds * TAU + noise2(u * 3, v * 1.5, seed) * 1.5;
      const amp = 0.028 + 0.02 * hang;
      const spread = 1 + hang * 0.25;
      return [cx + (u - 0.5) * w * spread + noise2(v * 2, seed, 3) * 0.03 * hang, y + (v < 0.02 ? noise2(u * 9, seed) * 0.01 : 0), z0 + 0.11 + Math.sin(ph) * amp + Math.sin(ph * 2.3 + 1) * 0.006 + hang * 0.03];
    }, { su: w * 1.8, sv: 2.4, attr: (g, u, v) => { g.aux2(0, (1 - v) ** 1.5); g.ao(0.65 + 0.35 * (0.5 + 0.5 * Math.sin(u * folds * TAU + noise2(u * 3, v * 1.5, seed) * 1.5))); } });
    g.aux2(0, 0); g.ao(1);
  };
  curtain(WIN.x0 - 0.2, 0.5, 1); curtain(WIN.x1 + 0.24, 0.46, 2);

  // ================================================================ desk
  G(2);
  const dy = Y0 + DESK.h;
  // local desk frame: +X along the desk (toward -Z world), +Z toward the sitter (+X world)
  const deskM = M.trs([DESK.x, Y0, DESK.z], PI / 2);
  const D = (x, y, z) => M.pt(deskM, [x, y, z]);
  info.deskM = deskM; info.D = D;
  solid(x0, DESK.z - DESK.w / 2, DESK.x + DESK.d / 2, DESK.z + DESK.w / 2);
  g.in(deskM, () => {
    const W = DESK.w, Dp = DESK.d, h = DESK.h;
    m(K.wood, '#7d6650', 0.45);
    g.rbox(0, h - 0.016, 0, W, 0.032, Dp, 0.006, 2);
    // drawer pedestal on the left, legs on the right
    m(K.paint, '#8f918c', 0.5);
    g.blk(-W / 2 + 0.24, 0.04, -0.02, 0.42, h - 0.072, Dp - 0.08, 0.004);
    for (let i = 0; i < 3; i++) {
      const yy = 0.06 + i * 0.215, out = i === 2 ? 0.05 : 0;
      m(K.paint, '#9a9b95', 0.45); g.rbox(-W / 2 + 0.24, yy + 0.1, Dp / 2 - 0.055 + out, 0.4, 0.205, 0.018, 0.004);
      if (out) { m(K.paint, '#77786f', 0.6); g.blk(-W / 2 + 0.24, yy + 0.02, Dp / 2 - 0.2, 0.37, 0.15, 0.28, 0.003); m(K.edges, '#cfcabd', 0.8); g.blk(-W / 2 + 0.24, yy + 0.15, Dp / 2 - 0.12, 0.3, 0.04, 0.1, 0.002); }
      m(K.metal, '#8d8d8a', 0.35, 1); g.rbox(-W / 2 + 0.24, yy + 0.15, Dp / 2 - 0.035 + out, 0.12, 0.012, 0.02, 0.005);
    }
    m(K.metal, '#2e3032', 0.45, 0.8);
    for (const z of [-Dp / 2 + 0.05, Dp / 2 - 0.05]) g.blk(W / 2 - 0.05, 0, z, 0.035, h - 0.03, 0.035, 0.004);
    g.rbox(W / 2 - 0.05, 0.12, 0, 0.03, 0.03, Dp - 0.1, 0.004);
    m(K.paint, '#85867f', 0.6); g.rbox(0.2, h - 0.2, -Dp / 2 + 0.03, W - 0.55, 0.34, 0.015, 0.003);

    // ---- monitor
    const mon = (mx, mz, yaw) => g.at([mx, h, mz], yaw, () => {
      m(K.flat, '#1e2023', 0.45);
      g.blk(0, 0, 0, 0.24, 0.012, 0.18, 0.005);
      g.rbox(0, 0.16, -0.05, 0.05, 0.32, 0.025, 0.008);
      const cy = 0.33, sw = 0.6, sh = 0.3375;
      g.at([0, cy, -0.02], [-0.06, 0, 0], () => {
        m(K.flat, '#1b1c1f', 0.5);
        g.rbox(0, 0.004, 0, sw + 0.016, sh + 0.03, 0.018, 0.004);
        g.rbox(0, 0, -0.025, 0.36, 0.22, 0.04, 0.018, 3);
        m(K.screen, [0.86, 0.93, 1.0], 0.2, 0, { ch: CH.screen });
        g.panel(0, 0.01, 0.0095, sw, sh, A.screen);
        m(K.glow, '#cfe0ff', 0.5, 0, { e: 0.15, ch: CH.screen }); g.box(sw / 2 - 0.02, -sh / 2 - 0.004, 0.0095, 0.006, 0.003, 0.002);
        // sticky notes on the bezel
        [[-sw / 2 + 0.01, sh / 2 - 0.02, 0.08, 0], [sw / 2 - 0.005, -0.06, -0.1, 1], [sw / 2 + 0.01, 0.03, 0.05, 3]].forEach(([x, y, r, n]) => g.at([x, y, 0.012], [0, 0, r], () => note(g, A['note' + n], 0.07)));
      });
      info.screen = { pos: g.tp([0, cy + 0.01, -0.005]), n: norm(M.dir(g.m, [0, 0.06, 1])), hw: sw / 2, hh: sh / 2 };
    });
    const note = (g, r, s) => { mat(g, K.atlas, [0.8, 0.8, 0.8], 0.8, 0, { tr: 0.3 }); g.patch(3, 4, (u, v) => [(u - 0.5) * s, (v - 0.5) * s, (1 - v) ** 2 * 0.012], { uv: (u, v) => [lerp(r[0], r[2], u), lerp(r[3], r[1], v)] }); };
    mon(-0.06, -0.17, 0.04);

    // ---- keyboard
    g.at([-0.07, h, 0.17], -0.04, () => {
      m(K.flat, '#26282b', 0.5); g.rbox(0, 0.009, 0, 0.44, 0.018, 0.14, 0.005);
      const kr = A.keys, cw = (kr[2] - kr[0]) / 16, chh = (kr[3] - kr[1]) / 5;
      const rowsK = [[0, 13], [13, 13], [26, 11], [37, 10]];
      let ki = 0;
      for (let r = 0; r < 6; r++) {
        let x = -0.208; const z = -0.058 + r * 0.0225 + (r ? 0.004 : 0);
        const n = r === 5 ? 8 : 15;
        for (let c = 0; c < (r === 5 ? 8 : 21); c++) {
          let w = 0.0185;
          if (r === 5) w = [1.3, 1.3, 1.3, 6.5, 1.3, 1.3, 1.3, 1.7][c] * 0.0195 - 0.001;
          else if (c === 0 && r > 1) w = 0.0185 + (r - 1) * 0.008;
          if (x + w > 0.212) break;
          const kd = r === 0 ? 0.012 : 0.019;
          m(K.flat, '#2c2e31', 0.55); g.rbox(x + w / 2, 0.022, z, w, 0.009, kd, 0.002, 1);
          let gi = 79;
          if (r >= 1 && r <= 4) { const [s0, cnt] = rowsK[r - 1]; const j = c - (r > 1 ? 1 : 0); if (j >= 0 && j < cnt) gi = s0 + j; }
          if (gi < 79) { m(K.keys, [0.9, 0.9, 0.9], 0.55); const u = kr[0] + (gi % 16) * cw, v = kr[1] + Math.floor(gi / 16) * chh; g.flat(x + w / 2, 0.0268, z, 0.014, 0.015, [u, v, u + cw, v + chh]); }
          x += w + 0.0012 + (c === 14 ? 0.012 : 0); ki++;
        }
      }
    });
    // mouse + pad
    m(K.cloth, '#2a2d31', 0.9); g.at([0.31, h, 0.19], 0.06, () => g.blk(0, 0, 0, 0.24, 0.003, 0.2, 0.001, 1));
    g.at([0.32, h + 0.003, 0.2], 0.2, () => { m(K.gloss, '#2a2c2f', 0.45); g.patch(20, 12, (u, v) => { const a = u * TAU, e = v * PI / 2; const zz = -Math.sin(a); const hh = 0.034 * (1 + zz * 0.25); return [Math.cos(a) * Math.cos(e) * 0.031 * (1 - 0.1 * Math.cos(zz * 3)), Math.sin(e) ** 0.8 * hh, zz * Math.cos(e) * 0.056]; }, { wrap: true });
      m(K.flat, '#111111', 0.6); g.at([0, 0.0215, -0.022], [0, 0, PI / 2], () => g.cyl(0, -0.003, 0, 0.008, 0.006, 12)); });

    // ---- mug of cold coffee
    const mug = (x, z, yaw, c, fill = 0.6) => g.at([x, h, z], yaw, () => {
      m(K.gloss, c, 0.16);
      const base = col(c), clay = col('#8a7460');
      g.lathe([[0, 0.002], [0.033, 0], [0.037, 0.002], [0.0395, 0.008], [0.0405, 0.016], [0.041, 0.024], [0.0412, 0.03], [0.0412, 0.05], [0.041, 0.07], [0.041, 0.074], [0.041, 0.078], [0.041, 0.082], [0.041, 0.091], [0.0402, 0.0945], [0.0388, 0.095], [0.0376, 0.093], [0.0372, 0.07], [0.037, 0.012], [0, 0.01]], 48,
        { crease: 70, onRing: (g, i, p) => { const k = p[0] > 0.039 || p[1] < 0.01 ? smooth(0.026, 0.018, p[1]) : 0; const band = p[0] > 0.04 && p[1] > 0.072 && p[1] < 0.08 ? 0.45 : 0; g.rgb(...mix3(mix3(base, [0.10, 0.13, 0.17], band), clay, k)); g.ao(p[0] < 0.038 && p[1] > 0.005 && i > 12 ? 0.8 : 1); } });
      g.color(c); g.ao(1);
      g.tube(curve([[0.039, 0.075, 0], [0.062, 0.074, 0], [0.07, 0.05, 0], [0.06, 0.028, 0], [0.039, 0.024, 0]], 14), 0.0065, 10, { flat: 0.8 });
      // dried tide line
      m(K.flat, '#6e5644', 0.5); g.lathe([[0.037, 0.079], [0.0369, 0.012 + fill * 0.07]], 48);
      m(K.coffee, '#000000', 0.05);
      const cy = 0.012 + fill * 0.07, cI = g.v(0, cy, 0, 0, 1, 0, 0, 0);
      for (let i = 0; i <= 32; i++) { const a = (i / 32) * TAU; g.v(Math.cos(a) * 0.0369, cy, -Math.sin(a) * 0.0369, 0, 1, 0, Math.cos(a), Math.sin(a)); if (i) g.tri(cI, cI + i, cI + i + 1); }

    });
    mug(0.27, 0.0, 2.2, '#b9b3a6', 0.8);
    info.mug = D(0.27, h + 0.06, 0.0);
    

    // ---- paper stacks
    const sheet = (x, y, z, yaw, n, curl = 0.004, w = 0.21, d = 0.297) => g.at([x, y, z], yaw, () => {
      const r = A['doc' + (n % 6)], c1 = R() * curl, c2 = R() * curl, ph = R() * 6;
      m(K.atlas, [0.82, 0.82, 0.8], 0.75, 0, { tr: 0.25 });
      g.patch(6, 8, (u, v) => [(u - 0.5) * w, 0.0008 + c1 * (u ** 3) * 3 + c2 * ((1 - v) ** 4) * (1 - u) * 3 + Math.sin(v * 5 + ph) * 0.0006, (0.5 - v) * d], { uv: (u, v) => [lerp(r[0], r[2], u), lerp(r[3], r[1], v)] });
    });
    const stack = (x, y, z, hgt, yaw, o = {}) => {
      let yy = y; const w = o.w || 0.21, d = o.d || 0.297;
      g.at([x, 0, z], yaw, () => {
        let ox = 0, oz = 0;
        while (yy < y + hgt) {
          const t = Math.min(R.range(0.004, 0.022), y + hgt - yy + 0.004);
          ox += jit(0.005); oz += jit(0.005); ox *= 0.92; oz *= 0.92;
          const folder = R() < (o.folders ?? 0.16);
          const tilt = [jit(0.012), jit(o.mess ?? 0.07), jit(0.012)];
          g.at([ox + jit(0.004), yy, oz + jit(0.004)], tilt, () => {
            if (folder) { const fc = R.pick(['#a39a84', '#7c858c', '#8f8d86', '#8a7f76', '#a39a84']); m(K.card, fc, 0.7); g.blk(0, 0, 0, w + 0.012, 0.002, d + 0.012, 0); m(K.edges, '#c4c1b8', 0.85); g.blk(0.004, 0.002, 0, w, t, d, 0); m(K.card, fc, 0.7); g.blk(0, t + 0.002, 0, w + 0.012, 0.002, d + 0.012, 0); g.blk(-w / 2 - 0.006, 0, 0, 0.003, t + 0.004, d + 0.012, 0); }
            else { const tone = R.range(0.9, 1.05); m(K.edges, mul(col(R() < 0.15 ? '#cbc4ae' : '#c9c8c2'), tone), 0.85); g.blk(0, 0, 0, w, t, d, 0); }
          });
          yy += t + (folder ? 0.004 : 0);
          if (R() < 0.2) sheet(ox + jit(0.03), yy, oz + jit(0.03), jit(0.35), R.int(0, 5), 0.0015);
        }
        sheet(ox, yy, oz, jit(0.12), o.top ?? R.int(0, 5), 0.004);
      });
      return yy;
    };
    stack(-0.66, h, -0.15, 0.24, 0.1, { top: 0 });
    stack(-0.66, h, 0.17, 0.13, -0.25, { top: 3, mess: 0.12 });
    stack(0.72, h, -0.19, 0.33, -0.08, { top: 2 });
    stack(0.72, h, 0.17, 0.08, 0.2, { top: 5 });
    stack(-0.44, h, 0.2, 0.025, 0.2, { folders: 0, top: 1 });
    sheet(-0.3, h, 0.0, -0.25, 4, 0.003); sheet(0.3, h, -0.06, 0.35, 2, 0.002);
    const pen = (x, y, z, yaw, c = '#1f2a44') => g.at([x, y + 0.005, z], yaw, () => { m(K.gloss, c, 0.3); g.rod([-0.07, 0, 0], [0.06, 0, 0], 0.0048, 8); m(K.metal, '#b0b0b0', 0.3, 1); g.rod([0.06, 0, 0], [0.075, 0, 0], 0.0045, 8, 0.001); g.rod([-0.07, 0.005, 0], [-0.03, 0.006, 0], 0.0012, 4); });
    pen(-0.45, h + 0.03, 0.16, 0.8); pen(-0.3, h + 0.004, 0.02, 2.0, '#7a2a26');
    // pen cup
    g.at([-0.46, h, -0.27], 0, () => {
      m(K.metal, '#3a3c3e', 0.5, 0.7); g.lathe([[0, 0], [0.036, 0], [0.038, 0.1], [0.035, 0.1], [0.034, 0.005], [0, 0.005]], 20);
      for (let i = 0; i < 7; i++) { const a = i * 2.4, r = 0.012 + (i % 3) * 0.007; const b = [Math.cos(a) * r * 0.5, 0.01, Math.sin(a) * r * 0.5], t = [Math.cos(a) * 0.045, 0.14 + R() * 0.03, Math.sin(a) * 0.045]; m(K.gloss, R.pick(['#1f2a44', '#222222', '#a08a40', '#7a2a26', '#888c90']), 0.35); g.rod(b, t, 0.0045, 6); }
    });

    // ---- phone, face up
    g.at([0.52, h + 0.001, 0.26], -0.4, () => { m(K.gloss, '#15161a', 0.25); g.blk(0, 0, 0, 0.072, 0.008, 0.15, 0.004); m(K.atlas, [1, 1, 1], 0.1, 0, { e: 0.35, ch: CH.misc }); g.flat(0, 0.0083, 0, 0.066, 0.142, A.phone); });

    // ---- desk lamp (articulated)
    g.at([0.5, h, 0.03], -1.25, () => {
      m(K.paint, '#4c5254', 0.4, 0.3);
      g.lathe([[0, 0], [0.085, 0], [0.085, 0.012], [0.075, 0.022], [0.02, 0.028], [0, 0.028]], 28);
      const j0 = [0, 0.03, 0], j1 = [0, 0.33, -0.08], j2 = [0, 0.46, 0.13];
      for (const s of [-0.012, 0.012]) { g.rod(add(j0, [s, 0, 0]), add(j1, [s, 0, 0]), 0.005, 8); g.rod(add(j1, [s, 0, 0]), add(j2, [s, 0, 0]), 0.005, 8); }
      for (const j of [j0, j1, j2]) g.rod(add(j, [-0.02, 0, 0]), add(j, [0.02, 0, 0]), 0.012, 10);
      m(K.metal, '#999999', 0.3, 1);
      const sp = []; for (let i = 0; i <= 80; i++) { const t = i / 80, c = mix3(add(j0, [0, 0.05, 0.03]), add(j1, [0, -0.1, 0.05]), t); sp.push(add(c, [Math.cos(t * 90) * 0.006, 0, Math.sin(t * 90) * 0.006])); }
      g.tube(sp, 0.0012, 4);
      const dir = norm([0.25, -1, 0.45]);
      const head = add(j2, [0, 0.0, 0.03]);
      g.along(head, dir, () => {
        m(K.paint, '#4c5254', 0.4, 0.3);
        const prof = [[0.0, -0.05], [0.025, -0.05], [0.03, -0.03], [0.032, 0.0], [0.05, 0.03], [0.075, 0.08], [0.085, 0.12]];
        g.lathe(prof, 28, { crease: 60 });
        m(K.shade, '#e8e2d4', 0.5, 0, { e: 0.2, ch: CH.lamp });
        g.lathe(curve(prof.slice(3).map(([r, y]) => [r - 0.003, y]), 10), 28, { inward: true, crease: 60, onRing: (g, i, p) => g.emit(0.025 + 0.09 * Math.exp(-(((p[1] - 0.05) / 0.05) ** 2))) });
        m(K.glow, '#ffe9cc', 0.5, 0, { e: 0.35, ch: CH.lamp }); g.ball(0, 0.055, 0, 0.024, 14);
      });
      info.lamp = { pos: g.tp(mad(head, dir, 0.1)), dir: norm(M.dir(g.m, dir)) };
    });

    // ---- takeaway noodle cup, crumpled paper, receipts
    g.at([0.36, h, -0.25], 2.4, () => {
      m(K.atlas, [0.55, 0.55, 0.55], 0.6); const r = A.noodle;
      g.patch(28, 2, (u, v) => { const a = u * TAU, rr = lerp(0.036, 0.05, v); return [Math.cos(a) * rr, v * 0.105, -Math.sin(a) * rr]; }, { uv: (u, v) => [lerp(r[0], r[2], u), lerp(r[3], r[1], v)], wrap: true });
      m(K.paper, '#cfcabd', 0.6); g.lathe([[0.049, 0.105], [0.035, 0.004], [0, 0.004]], 28); g.torus(0, 0.105, 0, 0.05, 0.003, 28, 6);
      m(K.flat, '#6b4a2a', 0.3); g.cyl(0, 0.05, 0, 0.042, 0.004, 20);
      m(K.wood, '#b09a78', 0.6); g.rod([-0.02, 0.03, 0], [0.07, 0.2, 0.02], 0.003, 6); g.rod([-0.01, 0.03, 0.01], [0.085, 0.19, 0.0], 0.003, 6);
    });
    const crumple = (geo, x, y, z, r) => { mat(geo, K.paper, '#cfcdc6', 0.85); const f0 = geo.n, i0 = geo.ni, s = R() * 50; geo.ball(x, y + r * 0.8, z, r, 12); const c = geo.tp([x, y + r * 0.8, z]); geo.warp((p) => { const d = sub(p, c); const k = 1 + noise2(d[0] * 60 + s, d[1] * 60 + d[2] * 40, 5) * 0.7; return [c[0] + d[0] * k, c[1] + d[1] * k * 0.85, c[2] + d[2] * k]; }, f0, true, i0); };
    info.crumple = crumple;
    crumple(g, 0.2, h, -0.3, 0.03); crumple(g, -0.8, h, 0.02, 0.028);
    
    // reading glasses folded on the papers
    g.at([-0.45, h + 0.034, 0.27], 0.5, () => {
      m(K.gloss, '#1a1a1a', 0.3);
      for (const s of [-1, 1]) { const pts = rrect(0.05, 0.036, 0.012, 4).map(([a, b]) => [s * 0.034 + a, 0.004, b]); pts.push(pts[0]); g.tube(pts, 0.0022, 5); g.rod([s * 0.058, 0.006, -0.012], [-s * 0.04, 0.01, 0.0], 0.0018, 4); }
      g.rod([-0.01, 0.004, -0.008], [0.01, 0.004, -0.008], 0.002, 4);
    });
    // calculator-ish sticky pad, stapler
    g.at([-0.47, h, -0.08], 1.2, () => { m(K.gloss, '#33373b', 0.35); g.blk(0, 0, 0, 0.035, 0.012, 0.13, 0.004); g.at([0, 0.03, 0], [0.08, 0, 0], () => g.rbox(0, 0, 0, 0.032, 0.025, 0.13, 0.01)); });
    g.at([-0.36, h, -0.2], 0.3, () => { m(K.edges, '#cfc78e', 0.8); g.blk(0, 0, 0, 0.075, 0.012, 0.075, 0.001, 1); m(K.atlas, [0.8, 0.8, 0.8], 0.8); g.flat(0, 0.0125, 0, 0.075, 0.075, A.note0); });

    // cables
    m(K.flat, '#151515', 0.5);
    g.tube(curve([[-0.06, h + 0.3, -0.24], [0.05, h + 0.05, -0.3], [0.1, h + 0.004, -0.33], [0.2, h - 0.02, -0.37], [0.25, 0.3, -0.36], [0.3, 0.01, -0.3], [0.5, 0.01, -0.25]], 30), 0.004, 6);
    g.tube(curve([[-0.07, h + 0.01, 0.1], [-0.06, h + 0.004, 0.02], [-0.2, h + 0.004, -0.06], [-0.22, h + 0.004, -0.2], [-0.1, h + 0.004, -0.3], [-0.12, h - 0.05, -0.37], [-0.1, 0.2, -0.35], [0.45, 0.012, -0.27]], 30), 0.003, 5);
    m(K.flat, '#bdbdb6', 0.5); g.blk(0.55, 0, -0.25, 0.28, 0.04, 0.06, 0.008);
    m(K.glow, '#ff5030', 0.5, 0, { e: 0.2, ch: CH.misc }); g.box(0.67, 0.041, -0.25, 0.012, 0.003, 0.012);
    // tower PC under desk
    m(K.flat, '#202224', 0.5); g.blk(0.55, 0, 0.02, 0.2, 0.44, 0.42, 0.008);
    m(K.glow, '#9fc0ff', 0.5, 0, { e: 0.25, ch: CH.screen }); g.box(0.55, 0.38, 0.231, 0.01, 0.01, 0.002);
    // archive boxes under the desk
    m(K.card, '#8f7a5e', 0.85); g.at([0.05, 0, -0.08], 0.1, () => { g.blk(0, 0, 0, 0.4, 0.28, 0.32, 0.005); m(K.card, '#86725a', 0.85); g.blk(0, 0.25, 0, 0.41, 0.05, 0.33, 0.005); });
    stack(0.02, 0.3, -0.08, 0.12, 1.4);

    // ---- wall above the desk: cork board, shelf
    g.at([-0.25, 1.62, -Dp / 2 - 0.02 + 0.0], 0, () => {
      G(0);
      m(K.wood, '#6e5a46', 0.6); g.rbox(0, 0, 0.012, 0.96, 0.68, 0.024, 0.005);
      m(K.atlas, [0.7, 0.7, 0.7], 0.9); g.panel(0, 0, 0.0245, 0.92, 0.635, A.cork);
      // a child's drawing tucked at the corner, half behind a memo
      g.at([0.33, -0.2, 0.027], [0, 0, 0.07], () => { m(K.atlas, [0.6, 0.6, 0.6], 0.9); g.panel(0, 0, 0, 0.2, 0.15, A.drawing); });
      G(2);
    });
    g.at([0.62, 1.55, -Dp / 2 - 0.02], 0, () => {
      m(K.wood, '#7d6650', 0.5); g.rbox(0, 0, 0.11, 0.62, 0.025, 0.22, 0.004);
      m(K.metal, '#2e3032', 0.5, 0.8); for (const s of [-0.22, 0.22]) { g.box(s, -0.08, 0.005, 0.02, 0.16, 0.008); g.beam([s, -0.14, 0.01], [s, -0.015, 0.16], 0.015, 0.006); }
      books(g, -0.29, 0.0125, 0.11, 0.36, 0);
      // small dead-ish plant
      plant(g, 0.2, 0.0125, 0.11, 0.7);
    });
  });

  function books(geo, x, y, z, len_, depthAxis) {
    let cx = x; const sp = A.spines, sw = (sp[2] - sp[0]) / 16;
    const pal = ['#5a4a44', '#3f4c58', '#6b6455', '#4a5548', '#7a7468', '#2f3338', '#6e4f45', '#56606a', '#8a8272', '#44403c'];
    while (cx < x + len_) {
      const t = R.range(0.022, 0.05), hh = R.range(0.17, 0.25), d = R.range(0.13, 0.17), i = R.int(0, 15);
      const lean = cx > x + len_ - 0.06 ? -0.25 : 0;
      geo.at([cx + t / 2 + (lean ? 0.03 : 0), y, z + jit(0.01)], [0, 0, lean], () => {
        mat(geo, K.book, pal[i % 10], 0.6); geo.blk(0, 0, 0, t, hh, d, 0.003, 1);
        mat(geo, K.edges, '#bdb6a4', 0.9); geo.box(0, hh + 0.0005, -0.004, t - 0.006, 0.001, d - 0.012);
        mat(geo, K.atlas, [0.8, 0.8, 0.8], 0.6); geo.panel(0, hh / 2, d / 2 + 0.0008, t - 0.004, hh - 0.006, [sp[0] + i * sw, sp[1], sp[0] + (i + 1) * sw, sp[3]]);
      });
      cx += t + 0.002;
    }
  }
  function plant(geo, x, y, z, s = 1, droop = 1) {
    geo.at([x, y, z], R() * 6, () => {
      mat(geo, K.gloss, '#8d8f8a', 0.5); geo.lathe([[0, 0], [0.05, 0], [0.065, 0.1], [0.068, 0.11], [0.06, 0.11], [0.058, 0.095], [0, 0.095]], 20);
      mat(geo, K.concrete, '#2e2620', 1); geo.cyl(0, 0.09, 0, 0.058, 0.008, 16);
      for (let i = 0; i < 11; i++) {
        const a = i * 2.4 + R(), L = R.range(0.14, 0.26), up = R.range(0.6, 1.2), dr = R.range(0.3, 1.0) * droop;
        const dir = [Math.cos(a), 0, Math.sin(a)], side = [-dir[2], 0, dir[0]];
        const P = (t) => [dir[0] * L * t * 0.8, 0.1 + L * (up * t - dr * t * t * 0.9), dir[2] * L * t * 0.8];
        mat(geo, K.flat, '#4d5236', 0.7); geo.tube([0, 0.2, 0.4, 0.5].map(P), 0.003, 4);
        mat(geo, K.leaf, R.pick(['#4a5a3a', '#56603c', '#6a6440', '#43523a']), 0.5);
        geo.patch(4, 8, (u, v) => { const t = 0.4 + v * 0.75, c = P(t), w = Math.sin(Math.min(1, v) * PI) ** 0.8 * 0.035 * (1 - v * 0.3); const o = (u - 0.5) * 2; return [c[0] + side[0] * w * o, c[1] + Math.abs(o) * 0.008 - 0.0, c[2] + side[2] * w * o]; });
      }
    }, s);
  }

  // ================================================================ chair
  {
    const cx = -0.93, cz = -1.12;
    solid(cx - 0.25, cz - 0.25, cx + 0.25, cz + 0.25);
    g.at([cx, Y0, cz], -PI / 2 + 0.35, () => {
      // office chair facing +Z local
      m(K.flat, '#1f2022', 0.45);
      for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; const e = [Math.cos(a) * 0.3, 0.07, Math.sin(a) * 0.3]; g.beam([0, 0.11, 0], e, 0.045, 0.03, 0.008); g.ball(e[0], 0.028, e[2], 0.028, 10); }
      m(K.metal, '#77797b', 0.3, 1); g.cyl(0, 0.1, 0, 0.025, 0.3, 14);
      m(K.flat, '#1f2022', 0.45); g.cyl(0, 0.1, 0, 0.032, 0.16, 14); g.blk(0, 0.39, 0, 0.22, 0.05, 0.24, 0.01);
      m(K.cloth, '#3b3f44', 0.95); g.pillow(0, 0.475, 0.02, 0.48, 0.08, 0.46, { puff: 0.25 });
      m(K.flat, '#1f2022', 0.45); g.tube(curve([[0, 0.41, -0.1], [0, 0.42, -0.26], [0, 0.6, -0.29], [0, 0.75, -0.28]], 10), 0.02, 8, { flat: 0.5, side: [0, 0, 1] });
      for (const s of [-1, 1]) { g.tube(curve([[s * 0.2, 0.43, 0], [s * 0.27, 0.46, 0], [s * 0.28, 0.66, -0.02]], 8), 0.014, 8); g.rbox(s * 0.28, 0.67, 0.02, 0.07, 0.03, 0.25, 0.012); }
      // backrest
      m(K.cloth, '#3b3f44', 0.95);
      g.at([0, 0.82, -0.25], [-0.14, 0, 0], () => {
        g.pillow(0, 0, 0, 0.45, 0.52, 0.07, { axis: 2, puff: 0.3, fn: (p, u) => { p[2] += u * u * 0.05; } });
        // cardigan slung over the back
        m(K.knit, '#6b6660', 1);
        g.patch(24, 30, (u, v) => {
          const a = (u - 0.5) * 0.56; const t = v; // 0 front-low .. 0.5 top .. 1 back-low
          let y, z;
          if (t < 0.45) { y = lerp(-0.12 - 0.1 * Math.sin(u * 3), 0.25, t / 0.45); z = 0.055; }
          else if (t < 0.55) { const q = (t - 0.45) / 0.1 * PI; y = 0.25 + Math.sin(q) * 0.035; z = Math.cos(q) * 0.055; }
          else { y = lerp(0.25, -0.42 + 0.08 * Math.sin(u * 5), (t - 0.55) / 0.45); z = -0.06 - (t - 0.55) * 0.08; }
          const fold = Math.sin(u * 17 + t * 3) * 0.012 + noise2(u * 6, t * 5, 9) * 0.03;
          const edge = Math.max(0, Math.abs(a) - 0.2);
          return [a * (1 + (t > 0.55 ? (t - 0.55) * 0.3 : 0)) + 0.04, y - edge * 1.5, z + (a / 0.28) ** 2 * 0.04 + fold * (t < 0.5 ? 1 : -1.5)];
        }, { su: 0.6, sv: 1.2, flip: false });
      });
    });
  }

  // waste bin and floor clutter near the desk
  g.at([-1.75, Y0, -0.12], 0, () => {
    m(K.metal, '#55585a', 0.5, 0.6); g.lathe([[0, 0], [0.11, 0], [0.14, 0.3], [0.135, 0.3], [0.105, 0.01], [0, 0.01]], 24);
    for (let i = 0; i < 6; i++) info.crumple(g, jit(0.07), 0.24 + R() * 0.05, jit(0.07), 0.045);
  });
  info.crumple(g, -1.45, Y0, -0.05, 0.035); info.crumple(g, -1.55, Y0, 0.12, 0.03);

  // ================================================================ bookshelf on -X wall
  g.at([x0 + 0.17, Y0, 0.95], PI / 2, () => {
    const W = 1.1, Hh = 1.85, Dp = 0.3;
    m(K.wood, '#6f5d4b', 0.55);
    for (const s of [-1, 1]) g.blk(s * W / 2, 0, 0, 0.025, Hh, Dp, 0.003);
    g.blk(0, 0, -Dp / 2 + 0.005, W, Hh, 0.01, 0.002);
    for (let i = 0; i < 6; i++) {
      const y = 0.05 + i * 0.355; m(K.wood, '#6f5d4b', 0.55); g.blk(0, y, 0, W, 0.022, Dp, 0.003);
      const yy = y + 0.022; if (i === 5) break;
      if (i === 0) { for (let k = 0; k < 2; k++) { m(K.card, '#857258', 0.9); g.blk(-0.26 + k * 0.52, yy, 0, 0.46, 0.27, 0.27, 0.005); } }
      else if (i === 2) { // binders
        for (let k = 0; k < 7; k++) g.at([-0.48 + k * 0.075, yy, 0.02], [0, 0, k === 6 ? -0.3 : 0], () => { m(K.flat, ['#4d5a66', '#5d5f60', '#6a5f55', '#4f5a52'][k % 4], 0.5); g.blk(k === 6 ? 0.08 : 0, 0, 0, 0.068, 0.3, 0.25, 0.004); const b = A.binder, bw = (b[2] - b[0]) / 4; m(K.atlas, [0.75, 0.75, 0.75], 0.6); g.panel(k === 6 ? 0.08 : 0, 0.18, 0.126, 0.05, 0.06, [b[0] + (k % 4) * bw, b[1], b[0] + (k % 4 + 1) * bw, b[3]]); });
        for (let k = 0; k < 5; k++) { m(K.book, R.pick(['#5a4a44', '#3f4c58', '#7a7468']), 0.6); g.at([0.33, yy + k * 0.035, 0], jit(0.2), () => g.blk(0, 0, 0, 0.24, 0.034, 0.17, 0.003, 1)); }
      } else if (i === 3) {
        books(g, -0.52, yy, 0.03, 0.55);
        g.at([0.3, yy, 0.02], -0.3, () => g.at([0, 0.1, 0], [-0.15, 0, 0], () => { m(K.wood, '#3a302a', 0.5); g.rbox(0, 0, 0, 0.24, 0.18, 0.015, 0.003); m(K.atlas, [0.8, 0.8, 0.8], 0.3); g.panel(0, 0, 0.008, 0.21, 0.15, A.photo); }));
      } else { books(g, -0.52, yy, 0.03, i === 4 ? 0.4 : 0.95); if (i === 4) { m(K.card, '#7d7468', 0.9); g.blk(0.25, yy, 0, 0.36, 0.2, 0.25, 0.01); } }
    }
    g.at([-0.2, 0.05 + 5 * 0.355 + 0.022, 0], 0.15, () => { m(K.card, '#8a7558', 0.9); g.blk(0, 0, 0, 0.45, 0.3, 0.3, 0.006); });
  });
  solid(x0, 0.38, x0 + 0.34, 1.52);

  // ================================================================ bed on +X wall
  {
    const bx = x1 - 0.72, bz = 0.55;
    solid(bx - 0.72, bz - 1.05, x1, bz + 1.05);
    g.at([bx, Y0, bz], 0, () => {
      m(K.wood, '#5f5044', 0.6); g.blk(0, 0.12, 0, 1.42, 0.16, 2.08, 0.01);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.blk(sx * 0.66, 0, sz * 0.98, 0.06, 0.13, 0.06, 0.005);
      g.blk(0, 0.1, 1.04, 1.44, 0.85, 0.05, 0.012);
      m(K.cloth, '#a3a5a3', 0.95); g.pillow(0, 0.39, 0, 1.38, 0.24, 2.02, { puff: 0.06, div: 0.15 });
      // rumpled duvet
      m(K.cloth, '#66707a', 0.95);
      const f0 = g.n;
      g.patch(60, 70, (u, v) => {
        let x = (u - 0.5) * 1.9, z = lerp(-1.12, 0.55, v);
        const lump = noise2(x * 2.2, z * 2.2, 4) * 0.07 + noise2(x * 6, z * 5, 5) * 0.025 + Math.sin(x * 9 + z * 4 + noise2(x * 2, z * 2, 1) * 3) * 0.012;
        const heap = 0.1 * Math.exp(-(((x - 0.2) / 0.4) ** 2 + ((z - 0.1) / 0.5) ** 2));
        let y = 0.54 + Math.max(-0.01, lump + 0.03) + heap + smooth(0.8, 1, v) * 0.05;
        const ox = Math.max(0, -x - 0.66), oz = Math.max(0, -z - 0.99);
        const o = Math.hypot(ox, oz);
        if (o > 0) { const fold = Math.sin((x + z) * 22) * 0.012 * sat(o * 5); y -= o * 1.05; if (ox > 0) x = -0.66 - Math.min(ox, 0.06) - 0.02 - fold - o * 0.05; if (oz > 0) z = -0.99 - Math.min(oz, 0.05) - fold; }
        if (x > 0.7) { y -= (x - 0.7); x = 0.7 + (x - 0.7) * 0.1; }
        z += (u - 0.5) * 0.25 * v;
        return [x, Math.max(0.08, y), z];
      }, { su: 1.9, sv: 1.7, flip: true });
      m(K.cloth, '#b4b5b0', 0.95);
      g.at([-0.25, 0.57, 0.78], [0.12, 0.15, 0.03], () => g.pillow(0, 0, 0, 0.62, 0.15, 0.4, { puff: 0.6, fn: (p, u, v) => { p[1] -= 0.02 * Math.exp(-(u * u + v * v) * 4) * (p[1] > 0 ? 0 : 0); } }));
      g.at([0.38, 0.6, 0.8], [0.5, -0.2, 0], () => g.pillow(0, 0, 0, 0.6, 0.14, 0.4, { puff: 0.6 }));
    });
    // bedside cabinet
    g.at([x1 - 0.25, Y0, -0.85], 0, () => {
      m(K.wood, '#5f5044', 0.55); g.blk(0, 0, 0, 0.4, 0.5, 0.42, 0.008);
      m(K.wood, '#6a5a4c', 0.55); g.rbox(-0.2, 0.36, 0, 0.015, 0.18, 0.38, 0.004);
      m(K.book, '#4a5548', 0.6); g.at([0, 0.5, 0.05], 0.3, () => { g.blk(0, 0, 0, 0.15, 0.03, 0.21, 0.003); m(K.book, '#6e4f45', 0.6); g.blk(0.01, 0.03, 0, 0.14, 0.025, 0.2, 0.003); });
      m(K.gloss, '#9aa0a0', 0.1); g.lathe([[0, 0], [0.03, 0], [0.035, 0.11], [0.032, 0.11], [0.028, 0.006], [0, 0.006]], 18, { x: 0.05, y: 0.5, z: -0.13 });
    });
    solid(x1 - 0.45, -1.06, x1, -0.64);
  }
  // poster above the bed
  G(0);
  g.at([x1 - 0.005, Y0 + 1.65, 0.5], -PI / 2, () => { m(K.flat, '#26272a', 0.5); g.rbox(0, 0, 0.012, 0.66, 0.86, 0.025, 0.004); m(K.atlas, [0.72, 0.72, 0.72], 0.5); g.panel(0, 0, 0.0255, 0.6, 0.8, A.poster); });
  // a small framed photograph under the clock
  g.at([x1 - 0.005, Y0 + 1.35, -1.5], -PI / 2, () => { m(K.wood, '#4a3e34', 0.5); g.rbox(0, 0, 0.01, 0.34, 0.27, 0.02, 0.004); m(K.atlas, [0.7, 0.7, 0.7], 0.4); g.panel(0, 0, 0.0205, 0.29, 0.21, A.photo); });
  // calendar beside the window
  g.at([-1.42, Y0 + 1.55, z0 + 0.004], [0, 0, 0.015], () => { m(K.atlas, [0.75, 0.75, 0.75], 0.8); const r = A.calendar; g.patch(4, 6, (u, v) => [(u - 0.5) * 0.36, (v - 0.5) * 0.48, 0.004 + (1 - v) ** 2 * 0.02], { uv: (u, v) => [lerp(r[0], r[2], u), lerp(r[3], r[1], v)] }); });

  // wall clock on the +X wall, stopped at 00:42 when the magic begins
  {
    const cp = [x1 - 0.01, Y0 + 1.95, -1.55];
    info.clock = { pos: cp, m: M.trs(cp, -PI / 2) };
    g.in(info.clock.m, () => {
      m(K.flat, '#2b2c2e', 0.4); g.at([0, 0, 0], [PI / 2, 0, 0], () => g.lathe([[0.16, 0], [0.165, 0.01], [0.165, 0.04], [0.155, 0.045], [0.15, 0.03]], 40));
      m(K.atlas, [0.8, 0.8, 0.8], 0.5); const r = A.clock, c = g.v(0, 0, 0.03, 0, 0, 1, (r[0] + r[2]) / 2, (r[1] + r[3]) / 2);
      for (let i = 0; i <= 40; i++) { const a = (i / 40) * TAU, x = Math.cos(a), y = Math.sin(a); g.v(x * 0.152, y * 0.152, 0.03, 0, 0, 1, lerp(r[0], r[2], x * 0.5 + 0.5), lerp(r[1], r[3], 0.5 - y * 0.5)); if (i) g.tri(c, c + i, c + i + 1); }
      m(K.flat, '#1a1a1a', 0.5);
      g.at([0, 0, 0.034], [0, 0, -((0 + 42 / 60) / 12) * TAU], () => g.box(0, 0.035, 0, 0.012, 0.09, 0.003));
      g.at([0, 0, 0.037], [0, 0, -(42 / 60) * TAU], () => g.box(0, 0.055, 0, 0.008, 0.13, 0.003));
    });
    const hg = new Geo(100); mat(hg, K.flat, '#8a2a22', 0.5); hg.box(0, 0.045, 0.041, 0.003, 0.15, 0.002); hg.at([0, 0, 0.03], [PI / 2, 0, 0], () => hg.cyl(0, 0, 0, 0.008, 0.014, 10));
    info.hand = hg;
  }

  // ================================================================ back wall: door, fridge, cabinet
  G(0);
  g.at([-0.9, Y0, z1], PI, () => {
    m(K.paint, '#b0aea6', 0.5); g.blk(-0.47, 0, 0.02, 0.07, 2.12, 0.04); g.blk(0.47, 0, 0.02, 0.07, 2.12, 0.04); g.blk(0, 2.06, 0.02, 1.01, 0.07, 0.04);
    m(K.wood, '#7a6c5e', 0.5); g.rbox(0, 1.03, 0.012, 0.87, 2.05, 0.03, 0.004, 1, { grain: 1 });
    m(K.metal, '#9a9a96', 0.35, 1); g.rbox(0.36, 1.0, 0.03, 0.04, 0.16, 0.012, 0.004); g.rod([0.36, 1.02, 0.03], [0.36, 1.02, 0.08], 0.01); g.rod([0.36, 1.02, 0.08], [0.25, 1.02, 0.08], 0.01);
    // coat on a hook
    m(K.cloth, '#4a4640', 0.95);
    g.patch(20, 20, (u, v) => { const a = (u - 0.5) * PI * 1.2, w = 0.05 + 0.2 * smooth(1, 0.75, v) ; const y = 1.75 - (1 - v) * 0.95; const rr = w * (1 + 0.12 * Math.sin(u * 20)); return [-0.15 + Math.sin(a) * rr, y, 0.04 + Math.cos(a) * rr * 0.5 + 0.02]; }, { su: 0.6, sv: 1 });
    m(K.paint, '#c8c8c0', 0.4); g.rbox(0.68, 1.25, 0.006, 0.08, 0.08, 0.012, 0.004);
  });
  G(2);
  // fridge
  g.at([0.15, Y0, z1 - 0.36], PI, () => {
    m(K.paint, '#a9acab', 0.35, 0.2);
    g.blk(0, 0.03, 0, 0.6, 1.72, 0.6, 0.02, 2);
    g.rbox(0, 1.42, 0.32, 0.6, 0.64, 0.05, 0.015); g.rbox(0, 0.57, 0.32, 0.6, 1.04, 0.05, 0.015);
    m(K.metal, '#77797a', 0.35, 1); g.rbox(-0.25, 1.25, 0.36, 0.02, 0.22, 0.03, 0.008); g.rbox(-0.25, 0.9, 0.36, 0.02, 0.3, 0.03, 0.008);
    m(K.atlas, [0.75, 0.75, 0.75], 0.8); g.at([0.08, 1.45, 0.347], [0, 0, 0.06], () => g.panel(0, 0, 0, 0.2, 0.28, A.doc5)); g.at([-0.05, 0.85, 0.347], [0, 0, -0.08], () => g.panel(0, 0, 0, 0.09, 0.09, A.note2));
    m(K.card, '#8a7558', 0.9); g.at([0.05, 1.75, 0], 0.2, () => g.blk(0, 0, 0, 0.4, 0.25, 0.35, 0.005));
    info.fridge = g.tp([0, 0.8, 0]);
  });
  solid(-0.17, z1 - 0.72, 0.47, z1);
  // moving boxes that never got unpacked
  const cbox = (x, y, z, w, hh, d, yaw) => g.at([x, Y0 + y, z], yaw, () => {
    m(K.card, '#8f7a5e', 0.9); g.blk(0, 0, 0, w, hh, d, 0.008);
    m(K.atlas, [0.62, 0.62, 0.62], 0.9); g.panel(0, hh / 2, d / 2 + 0.001, w - 0.02, hh - 0.02, A.box);
    m(K.gloss, '#a89878', 0.35); g.box(0, hh + 0.0005, 0, 0.06, 0.001, d);
  });
  cbox(1.62, 0, -1.95, 0.5, 0.4, 0.45, -0.5 + PI); cbox(1.6, 0.4, -1.97, 0.42, 0.3, 0.36, PI - 0.2);
  cbox(-1.6, 0, 1.9, 0.5, 0.45, 0.4, 0.1);
  solid(1.3, z0, x1, -1.65);

  // floor stacks of files by the window side of the desk and near the shelf
  const floorStack = (x, z, n) => { let y = Y0; for (let i = 0; i < n; i++) { const t = R.range(0.03, 0.07); g.at([x + jit(0.02), y, z + jit(0.02)], jit(0.3), () => { if (R() < 0.5) { m(K.book, R.pick(['#5a4a44', '#3f4c58', '#7a7468', '#4a5548']), 0.6); g.blk(0, 0, 0, 0.24, t, 0.31, 0.004, 1); m(K.edges, '#bdb6a4', 0.9); g.blk(0.004, 0.004, 0, 0.236, t - 0.008, 0.3, 0.001, 1); } else { m(K.edges, '#c8c5bb', 0.9); g.blk(0, 0, 0, 0.22, t, 0.3, 0.002, 1); m(K.card, '#a89878', 0.8); g.blk(0, t, 0, 0.235, 0.004, 0.315, 0.001, 1); } }); y += t + 0.004; } };
  floorStack(-1.0, -2.18, 6); floorStack(-1.72, 0.2, 5);

  // rug
  G(3);
  g.at([-0.15, Y0, 0.35], 0.04, () => {
    m(K.atlas, [0.55, 0.55, 0.55], 1); const r = A.rugpat;
    g.patch(12, 16, (u, v) => [(u - 0.5) * 1.5, 0.008 + noise2(u * 4, v * 4, 2) * 0.004, (0.5 - v) * 2.0], { uv: (u, v) => [lerp(r[0], r[2], v), lerp(r[1], r[3], u)] });
  });
  G(2);
  // slippers
  for (const [x, z, a] of [[0.35, 0.9, 0.3], [0.42, 1.15, 1.1]]) g.at([x, Y0 + 0.01, z], a, () => { m(K.cloth, '#55504c', 1); g.pillow(0, 0.012, 0, 0.1, 0.025, 0.26, { puff: 0.1 }); g.pillow(0, 0.035, 0.05, 0.1, 0.05, 0.13, { puff: 0.5 }); });

  // a tired plant on the sill
  
  plant(g, WIN.x0 + 0.16, wy0, z0 - 0.02, 0.9, 1.3);

  // ceiling fixture (off)
  G(1);
  m(K.gloss, '#c9c9c4', 0.4); g.lathe([[0, -0.09], [0.12, -0.08], [0.2, -0.04], [0.22, 0]], 32, { x: 0, y: top, z: -0.1, crease: 80 });


  info.geo = g;
  return info;
}
