// The aedicule and apse that hold Rowena Ravenclaw.
import { PROF, TURN, v3, lerp, saturate, smoothstep as ss, PI, opening, archHead } from '../kit.js';
import { capital } from '../arch.js';
import { grid, star3, G } from './rav_geo.js';
import { buildStatue } from './rav_statue.js';
import { RW, onWall } from './rav_shell.js';
import { withArt, artQuad, atlasUV } from './rav_art.js';

export const NICHE = { hw: 0.98, y0: 0.3, spring: 4.8, back: 0.85, front: 0.42, plinth: 0.98, scale: 1.68 };
export const nicheHole = () => opening(NICHE.hw * 2, NICHE.spring + NICHE.hw - NICHE.y0, 'round', 0, 12).map(([x, y]) => [x, y + NICHE.y0]);

// minimal inscription alphabet on a 4x6 grid
const GLYPH = {
  A: 'M0,0 2,6 4,0|M1,2 3,2', B: 'M0,0 0,6 3,6 4,5 4,4 3,3 0,3|M3,3 4,2 4,1 3,0 0,0', D: 'M0,0 0,6 2,6 4,4 4,2 2,0 0,0', E: 'M4,6 0,6 0,0 4,0|M0,3 3,3',
  G: 'M4,5 3,6 1,6 0,5 0,1 1,0 3,0 4,1 4,3 2,3', H: 'M0,0 0,6|M4,0 4,6|M0,3 4,3', I: 'M2,0 2,6|M1,6 3,6|M1,0 3,0', M: 'M0,0 0,6 2,3 4,6 4,0', N: 'M0,0 0,6 4,0 4,6',
  O: 'M1,0 0,1 0,5 1,6 3,6 4,5 4,1 3,0 1,0', R: 'M0,0 0,6 3,6 4,5 4,4 3,3 0,3|M2,3 4,0', S: 'M4,5 3,6 1,6 0,5 0,4 1,3 3,3 4,2 4,1 3,0 1,0 0,1', T: 'M0,6 4,6|M2,6 2,0',
  U: 'M0,6 0,1 1,0 3,0 4,1 4,6', W: 'M0,6 1,0 2,4 3,0 4,6', Y: 'M0,6 2,3 4,6|M2,3 2,0', "'": 'M2,6 2,4.5', C: 'M4,5 3,6 1,6 0,5 0,1 1,0 3,0 4,1', L: 'M0,6 0,0 4,0', V: 'M0,6 2,0 4,6',
};
export function inscription(k, text, cx, cy, z, h, maxW) {
  let adv = h * 0.95; const n = text.length; if (n * adv > maxW) adv = maxW / n;
  const sx = (adv * 0.68) / 4, sy = h / 6, th = h * 0.09;
  let x = cx - (n * adv) / 2 + adv * 0.16;
  for (const ch of text) {
    const g = GLYPH[ch];
    if (g) for (const st of g.split('|')) {
      const pts = st.slice(1).split(' ').map((p) => { const [a, b] = p.split(',').map(Number); return [x + a * sx, cy - h / 2 + b * sy]; });
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[i + 1], l = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / l, uy = (by - ay) / l, nx = -uy * th, ny = ux * th, e = th * 0.7;
        k.face([ax - ux * e - nx, ay - uy * e - ny, z], [bx + ux * e - nx, by + uy * e - ny, z], [bx + ux * e + nx, by + uy * e + ny, z], [ax - ux * e + nx, ay - uy * e + ny, z], [0, 0, 1]);
      }
    }
    x += adv;
  }
}

export function buildNiche(room, L, art = {}) {
  const k = room.k, { hw, y0, spring, back, front, plinth, scale } = NICHE;
  const a = L.axis;
  // apse plan: from the front plane back into the wall
  const zc = -0.05; // centre of the apse curve
  const apse = (t, r = 1) => { const an = lerp(-PI / 2, PI / 2, t); return [Math.sin(an) * hw * r, zc - Math.cos(an) * back * r]; };

  onWall(k, room, a, 0, () => {
    // ---- apse interior: quiet midnight blue, fluted, with a sparse scatter of gilt stars
    k.m('rav_apse');
    grid(k, 48, 6, (u, v, o) => { const fl = Math.abs(Math.cos(u * PI * 12)), [x, z] = apse(u, 1 - 0.02 * (1 - fl)); o.x = x; o.y = lerp(y0, spring, v); o.z = z; o.s = u * 3.2; o.t = o.y; o.ao = (0.55 + 0.4 * Math.sin(u * PI)) * (0.75 + 0.25 * fl) * (0.7 + 0.3 * ss(0, 0.3, v)); }, { face: (x, y, z) => [-x, 0, zc - z + 0.01] });
    k.m('rav_gilt', 0.7);
    for (let i = 0; i < 12; i++) for (let j = 0; j < 7; j++) {
      if ((i + j) % 2) continue;
      const u = (i + 0.5) / 12, [x, z] = apse(u, 0.975), an = lerp(-PI / 2, PI / 2, u);
      k.tf(x, y0 + 1.0 + j * 0.5, z, -an, () => star3(k, 4, 0.035, 0.012, 0.35, 0));
    }
    k.m('rav_apse');
    // half dome with gilded flutes
    grid(k, 56, 12, (u, v, o) => {
      const b = (v * PI) / 2, r = Math.cos(b), fl = Math.abs(Math.cos(u * PI * 14));
      const [x, z] = apse(u, r * (1 - 0.03 * (1 - fl)));
      o.x = x; o.y = spring + Math.sin(b) * hw; o.z = z; o.s = u * 3; o.t = v * 1.6; o.ao = 0.55 + 0.4 * fl;
    }, { face: (x, y, z) => [-x, spring - y, zc - z + 0.01] });
    k.m('rav_gilt');
    for (let i = 0; i < 14; i++) { const pts = []; for (let j = 0; j <= 8; j++) { const b = (j / 8) * 1.35, [x, z] = apse((i + 0.5) / 14, Math.cos(b) * 0.965); pts.push([x, spring + Math.sin(b) * hw * 0.99, z]); } k.pipe(pts, 0.012, 4); }
    { const pts = []; for (let i = 0; i <= 20; i++) { const [x, z] = apse(i / 20, 0.99); pts.push([x, spring, z]); } k.m('rav_gilt'); k.sweep(PROF.rect(0.05, 0.06, 0.3), pts, { closed: true, ref: [0, 1, 0] }); }
    // straight cheeks from apse to front
    k.m('rav_trim');
    for (const s of [-1, 1]) { k.rectZY(zc - 0.15, y0, front, spring, s * (hw - 0.002), -s); }
    const head = archHead(hw * 2, 'round', 0, 12).map(([x, y]) => [x, y + spring]);
    k.reveal(head, front, head, zc, { aoA: 0.95, aoB: 0.8 });
    // coffer stars in the soffit
    k.m('rav_gilt');
    for (let i = 1; i < 8; i++) { const an = (i / 8) * PI; k.along([Math.cos(an) * (hw - 0.005), spring + Math.sin(an) * (hw - 0.005), (zc + front) / 2], [-Math.cos(an), -Math.sin(an), 0], () => k.tf(0, 0, 0, [-PI / 2, 0, 0], () => star3(k, 8, 0.1, 0.03, 0.45))); }

    // ---- aedicule front
    const OW = hw + 0.36, top = spring + hw + 0.32;
    const hole = nicheHole();
    k.m('rav_marble2');
    k.wall(-OW, 0, OW, top, [{ pts: hole }], { z: front, step: 0.7 });
    for (const s of [-1, 1]) k.rectZY(-0.3, 0, front, top, s * OW, s);
    k.rectXZ(-OW, -0.3, OW, front, top);
    k.m('rav_floor'); k.rectXZ(-hw, zc - back, hw, front, y0);
    k.m('rav_trim');
    k.archMould(hole, PROF.arch(0.3), front);
    // steps
    k.m('rav_marble2');
    k.blk(0, 0, front + 0.15, OW * 2 + 0.3, 0.15, 0.9, 0.02);
    k.blk(0, 0.15, front + 0.02, OW * 2 + 0.14, 0.15, 0.66, 0.02);
    // paired columns
    for (const s of [-1, 1]) {
      const x = s * (hw + 0.27), z = front + 0.14;
      k.m('rav_marble2'); k.blk(x, y0, z, 0.32, 0.75, 0.32, 0.02); k.rb(x, y0 + 0.78, z, 0.36, 0.07, 0.36, 0.015);
      k.m('rav_bronze'); k.lathe2(x, y0 + 0.81, z, [[0.16, 0], [0.16, 0.05], [0.13, 0.09], [0.145, 0.13], [0.115, 0.2]], { seg: 16 });
      k.m('rav_lapis');
      k.lathe2(x, y0 + 1.0, z, [[0.115, 0], [0.118, 1.0], [0.1, spring - y0 - 1.3]], { seg: 32, fixed: true, mod: (an) => 1 - 0.05 * Math.pow(Math.abs(Math.sin(an * 8)), 0.5) });
      k.m('rav_bronze'); capital(k, x, spring - 0.3, z, 0.1, 0.3, { seg: 12, leaves: 8 });
      k.m('rav_marble2'); k.rb(x, spring + 0.08, z - 0.05, 0.42, 0.16, 0.46, 0.02);
      // upper pilaster continuing to the entablature
      k.rb(x, (spring + 0.16 + top) / 2, front + 0.04, 0.26, top - spring - 0.16, 0.1, 0.015);
      k.m('rav_gilt'); k.bx(x, (spring + 0.16 + top) / 2, front + 0.093, 0.03, top - spring - 0.5, 0.01);
      // spandrel star
      k.tf(s * (hw - 0.1), spring + hw - 0.04, front + 0.005, 0, () => star3(k, 8, 0.15, 0.05, 0.4, PI / 2, 0.65));
    }
    // entablature and segmental pediment
    k.m('rav_marble2');
    k.rb(0, top + 0.1, front / 2 + 0.05, OW * 2 + 0.1, 0.2, front + 0.5, 0.02);
    k.m('rav_lapis'); k.rb(0, top + 0.36, front / 2 + 0.03, OW * 2, 0.32, front + 0.42, 0.01);
    if (!withArt(art, k, (q) => artQuad(q, art.mat('atlas'), atlasUV('name'), 0, top + 0.36, front + 0.246, 2.2, 0.3))) { k.m('rav_gilt'); inscription(k, 'ROWENA RAVENCLAW', 0, top + 0.36, front + 0.245, 0.15, 2.3); }
    k.m('rav_marble2');
    k.courseAlong([[-OW - 0.02, top + 0.52, -0.2], [-OW - 0.02, top + 0.52, front + 0.26], [OW + 0.02, top + 0.52, front + 0.26], [OW + 0.02, top + 0.52, -0.2]], PROF.cornice(0.7), { side: 1 });
    k.rectXZ(-OW - 0.02, -0.2, OW + 0.02, front + 0.26, top + 0.8);
    const ped = archHead(OW * 2 - 0.2, 'seg', 0.62, 10).map(([x, y]) => [x, y + top + 0.8]);
    k.m('rav_paint'); k.poly(ped, front + 0.05);
    k.m('rav_marble2');
    k.reveal(ped, front + 0.05, ped, -0.2, { out: true });
    k.archMould(ped, [[-0.05, -0.1], [-0.05, 0.12], [0.02, 0.2], [0.12, 0.24], [0.16, 0.15], [0.16, -0.3]], front + 0.05);
    k.m('rav_gilt'); k.tf(0, top + 1.05, front + 0.06, 0, () => { star3(k, 16, 0.25, 0.08, 0.4, PI / 2, 0.7); });
    for (const s of [-1, 1]) { k.m('rav_bronze'); k.turn(s * (OW - 0.05), top + 0.8, front + 0.15, 0.11, 0.6, TURN.urn, 12); k.turn(s * (OW - 0.05), top + 1.38, front + 0.15, 0.06, 0.25, TURN.finial, 8); }

    // ---- plinth
    const pz = 0.02, py = y0;
    k.m('rav_marble2');
    k.blk(0, py, pz, 1.5, 0.16, 1.15, 0.025);
    k.blk(0, py + 0.16, pz, 1.38, 0.1, 1.03, 0.03);
    k.m('rav_lapis'); k.blk(0, py + 0.26, pz, 1.26, plinth - 0.46, 0.92, 0.015);
    k.m('rav_marble2');
    k.blk(0, py + plinth - 0.2, pz, 1.34, 0.08, 1.0, 0.025);
    k.blk(0, py + plinth - 0.12, pz, 1.44, 0.12, 1.1, 0.025);
    const fz = pz + 0.462, my = py + 0.26 + (plinth - 0.46) / 2;
    k.m('rav_gilt');
    k.tbar([[-0.58, my - 0.225], [-0.58, my + 0.225], [0.58, my + 0.225], [0.58, my - 0.225]], 0.02, 0.012, fz, { loop: true });
    if (!withArt(art, k, (q) => artQuad(q, art.mat('atlas'), atlasUV('motto', 1), 0, my, fz + 0.004, 1.15, 0.44))) {
      inscription(k, 'WIT BEYOND MEASURE', 0, my + 0.08, fz + 0.003, 0.075, 1.0);
      inscription(k, "IS MAN'S GREATEST TREASURE", 0, my - 0.08, fz + 0.003, 0.075, 1.02);
    }
  });

  // statue
  const [sx, sz] = L.at(a, RW - 0.05);
  const base = y0 + plinth;
  const f = room.kit('statue');
  room.kitCfg.statue = { tier: 0, shadow: true, shadowDist: 60 };
  f.m('rav_marble2');
  f.tf(sx, base, sz, L.inward(a), () => {
    f.lathe2(0, 0, 0, [[0.64, 0], [0.64, 0.06], [0.61, 0.09], [0, 0.09]], { seg: 32, sz: 0.8 });
  });
  const from = f.vcount;
  f.tf(sx, base + 0.085, sz, L.inward(a) + 0.12, () => buildStatue(f, { res: 0.75, mat: 'rav_marble', diadem: 'rav_diadem', gem: ['gem', [0.06, 0.18, 0.8]] }), scale);
  // a touch of baked modelling so the carving reads even under flat fill
  const kd = L.P(-0.6, 0.75), key3 = v3.norm([kd[0], 0.75, kd[1]]);
  f.edit(from, (p, n, io) => {
    const d = n[0] * key3[0] + n[1] * key3[1] + n[2] * key3[2], s = 0.6 + 0.4 * saturate(d * 0.75 + 0.4);
    io.r *= s; io.g *= s + (1 - s) * 0.04; io.b *= s + (1 - s) * 0.16;
  });

  // colliders
  const [cx, cz] = L.at(a, RW - 0.3);
  room.col(cx, 0, cz, (hw + 0.45) * 2, 4, 1.2, L.inward(a));
  room.reserve(cx, cz, 1.9);

  // light on the figure: a key from high on one side and a soft cool fill
  const key = L.P(RW - 2.4, 2.2), fill = L.P(RW - 1.8, -1.8);
  room.light(key[0], 5.4, key[1], { i: 20, r: 8, color: [1, 0.88, 0.72], size: 0.3, flicker: 0, vol: 0.1, mode: 'torch' });
  room.light(fill[0], 2.6, fill[1], { i: 1.8, r: 5, color: [0.65, 0.78, 1.0], size: 0.5, flicker: 0, vol: 0, mode: 'torch' });
  return { x: sx, z: sz, y: base };
}
