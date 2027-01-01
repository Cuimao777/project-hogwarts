// Where sculpted cliffs go, and the volumes they must respect.
import { sstep, smax, smin, n2, sat, clamp } from './noise.js';
import { chuteFor } from './chute.js';

const segD = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = sat(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)); return Math.hypot(x - ax - dx * t, z - az - dz * t); };

export function cliffRegions(plan, T, q = 1) {
  const H = plan.harbour, m = H.mouth, [mdx, , mdz] = m.dir;
  const vault = plan.buildingById.slytherin_vault, sett = plan.buildingById.badger_sett;
  const vx0 = vault.center[0] - vault.size[0] / 2, vx1 = vault.center[0] + vault.size[0] / 2, vz0 = vault.center[1] - vault.size[1] / 2, vz1 = vault.center[1] + vault.size[1] / 2;
  const falls = plan.waterfalls;
  const cis = falls.find((f) => f.id === 'cistern_fall');
  const box = (x, y, z, x0, y0, z0, x1, y1, z1) => { const dx = Math.max(x0 - x, x - x1), dy = Math.max(y0 - y, y - y1), dz = Math.max(z0 - z, z - z1); return Math.hypot(Math.max(dx, 0), Math.max(dy, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dy, dz), 0); };
  const lowRooms = plan.rooms.filter((r) => !r.virtual && r.y < plan.G && r.bounds.max[2] > 20);
  const bridges = plan.bridges.filter((b) => b.from);
  const near = [];
  for (const p of plan.paths) for (const s of p.samples) if (s[0] > -260 && s[0] < 380 && s[2] > -530 && s[2] < 140) near.push({ x: s[0], z: s[2], w: p.width / 2 });

  const castleCut = (x, y, z, d) => {
    // harbour mouth: arched opening
    const rx = x - m.pos[0], rz = z - m.pos[2], al = rx * mdx + rz * mdz, ac = Math.abs(rx * mdz - rz * mdx);
    if (al > -40 && al < 60 && ac < 30) {
      const hw = m.width / 2 + 1.0, spring = m.height + 2 - hw * 0.6;
      const arch = y < spring ? ac - hw : Math.hypot(ac, (y - spring) / 0.75) - hw;
      const tun = Math.max(arch, -al - 40, al - 60, -10 - y);
      d = smax(d, -tun, 1.5);
    }
    // drowned vaults and the water in front of their windows
    if (x > vx0 - 20 && x < vx1 + 20 && z > vz0 - 5) {
      d = Math.max(d, -box(x, y, z, vx0 - 0.5, vault.baseY - 30, vz0, vx1 + 0.5, vault.topY + 0.3, vz1 + 0.5));
      d = smax(d, -box(x, y, z, vx0 - 3, -60, vz1 - 0.2, vx1 + 3, vault.topY + 2.5, vz1 + 80), 2.0);
    }
    // sett windows
    const sd = Math.hypot(x - sett.center[0], z - sett.center[1]) - sett.radius;
    if (sd < 30) {
      d = Math.max(d, -Math.max(sd - 0.6, sett.baseY - 1 - y));
      d = smax(d, -box(x, y, z, sett.center[0] - 14, sett.baseY - 1.2, sett.center[1] + 2, sett.center[0] + 14, 200, sett.center[1] + 40), 1.5);
    }
    for (const r of lowRooms) {
      const b = r.bounds; if (x < b.min[0] - 2 || x > b.max[0] + 2 || z < b.min[2] - 2 || z > b.max[2] + 2 || y < b.min[1] - 2 || y > b.max[1] + 2) continue;
      d = Math.max(d, -Math.max(plan.geom.shapeSDF(r, x, z) - 1, b.min[1] - 1 - y, y - b.max[1] - 1));
    }
    return d;
  };

  const regions = [];
  regions.push({
    name: 'castle', x0: -250, z0: -215, x1: 370, z1: 135, y0: -22, y1: 70, s: 0.75 / q, g: 1, dy: 1, S: 6.5, amp: 5, block: 1.25, dip: 0.14, seed: 11,
    constrain: true, grow: 3, reliefR: 14, minRelief: 7, crest: 5, slope0: 0.75, slope1: 1.15, tint: 0.5, blocks: { size: 0.95, out: 0.28 },
    // no loose blocks on the gentle hillside west of the crag
    skip: (x, y, z) => x < -211 && z > -15,
    // dress the western end of the crag, where rock runs out into the hillside
    seam: (x, y, z) => sstep(-196, -222, x) * sstep(0, 20, z + 10) * (0.45 + 0.4 * n2(x / 8 + y / 11, z / 8)),
    mask: (x, z) => {
      let w = 1;
      for (const p of near) w = Math.min(w, sstep(p.w + 1, p.w + 8, Math.hypot(x - p.x, z - p.z)));
      return w;
    },
    force: (x, z) => (x > vx0 - 8 && x < vx1 + 8 && z > vz0 && z < vz1 + 6 ? 1 : 0),
    // roof the exposed top of the drowned vaults with rock
    shape: (x, z, h) => {
      const ex = Math.max(vx0 - x, x - vx1, 0), ez = Math.max(vz0 - 6 - z, z - (vz1 + 1.5), 0), e = Math.hypot(ex, ez);
      if (e > 14) return h;
      const cap = vault.topY + 4.5 + n2(x / 12, z / 12) * 1.5 + Math.max(0, vz1 - z) * 0.25 - e * 2.2;
      return Math.max(h, Math.min(cap, -3));
    },
    disp: (x, y, z, disp, rel) => {
      // narrow gorge: restrain growth
      if (x > 160 && x < 240 && z < 60) disp *= 0.6;
      if (cis) { const dd = segD(x, z, cis.top[0], cis.top[2], cis.bottom[0], cis.bottom[2]); disp *= mix1(0.15, sstep(2, 9, dd)); }
      const rx = x - m.pos[0], rz = z - m.pos[2], ac = Math.abs(rx * mdz - rz * mdx), al = rx * mdx + rz * mdz;
      if (al > -30 && al < 50) disp *= mix1(0.5, sstep(8, 22, ac) + sstep(14, 30, y));
      // taper off where the crag runs down into the western hillside
      if (x < -200 && z > -10) disp *= mix1(0.2, sstep(-220, -204, x));
      return disp;
    },
    cut: castleCut,
  });
  regions.push({
    name: 'gorge', x0: 150, z0: -520, x1: 330, z1: -185, y0: 8, y1: 70, s: 0.8 / q, g: 1, dy: 1, S: 4.5, amp: 2.4, block: 1.1, dip: 0.2, seed: 12,
    grow: 2, reliefR: 10, minRelief: 5, crest: 3, slope0: 0.6, slope1: 0.95, tint: 0.8, blocks: { size: 1.1, out: 0.2 },
    mask: (x, z) => { let w = 1; for (const p of near) w = Math.min(w, sstep(p.w + 1, p.w + 8, Math.hypot(x - p.x, z - p.z))); for (const b of bridges) if (b.ground) w = Math.min(w, sstep(b.width, b.width + 10, segD(x, z, b.from[0], b.from[2], b.to[0], b.to[2]))); return w; },
  });
  const stacks = plan.headland.stacks;
  regions.push({
    name: 'headland', x0: 470, z0: 520, x1: 1330, z1: 960, y0: -16, y1: 300, s: 2.0 / q, g: 2.5, dy: 3, S: 16, amp: 11, block: 0.9, dip: 0.22, seed: 21,
    grow: 6, reliefR: 40, minRelief: 25, crest: 14, crestK: 0.5, slope0: 0.8, slope1: 1.3, tint: 0.4, tile: 48,
    // the prow faces the opening shot
    detail: { x1: 760, s: 1.0 / q, ov: 12 }, rock: { ca: 0.8, sa: -0.6 }, blocks: { size: 1.0, tall: 1.15, out: 0.32, core: 0.7 }, aoK: 2.0,
    // jointed hero treatment on the prow and the faces seen from the opening shots
    hero: { x1: 760, keep: 0.68,
      // beside the stacks the mask thins out; keep the bare core and packing out of sight there
      bare: (x, z) => { let w = 0; for (const st of stacks) w = Math.max(w, 1 - sstep(st.radius + 14, st.radius + 40, Math.hypot(x - st.center[0], z - st.center[1]))); return w; }, weight: (x) => 1 - sstep(700, 745, x), clear: (x, z, r) => stacks.every((st) => Math.hypot(x - st.center[0], z - st.center[1]) > st.radius * 1.6 + r) },
    // the stacks are separate meshes; keep their heightfield cones out of this shell
    shape: (x, z, h) => { for (const st of stacks) { const d = Math.hypot(x - st.center[0], z - st.center[1]) - st.radius; if (d < 10) h = Math.min(h, -14 + Math.max(0, d) * 1.5); } return h; },
    mask: (x, z) => { let w = 1 - sstep(1150, 1300, x); for (const st of stacks) w = Math.min(w, sstep(st.radius + 6, st.radius + 16, Math.hypot(x - st.center[0], z - st.center[1]))); return w; },
  });
  for (const st of plan.streams) {
    if (!st.lip) continue;
    const L = st.lip, cx = L.x - L.dx * 120, cz = L.z - L.dz * 120, R = 330, ch = chuteFor(plan, st);
    regions.push({
      name: 'falls_' + st.id, x0: cx - R, z0: cz - R, x1: cx + R, z1: cz + R, y0: -8, y1: L.y + 110, s: 1.6 / q, g: 2, dy: 2, S: 10, amp: 6, block: 1.1, dip: 0.1, seed: 31 + regions.length,
      grow: 4, reliefR: 24, minRelief: 14, crest: 8, slope0: 0.8, slope1: 1.2, tint: 0.6, extraReach: 40, extraUp: 16,
      detail: { x0: L.x - 75, x1: L.x + 75, z0: L.z - 75, z1: L.z + 75, s: 1.0 / q, ov: 8 },
      force: (x, z) => { const [al, ac] = ch.toLocal(x, z); return al > -30 && al < 14 && Math.abs(ac) < 110 ? 1 : 0; },
      crags: (crags) => { for (const b of ch.crags.blocks) crags.add(b); },
      skip: (x, y, z) => { const [al, ac] = ch.toLocal(x, z); return al > -30 && Math.abs(ac) < ch.gully(y) + 6; },
      mask: (x, z) => {
        const rx = x - L.x, rz = z - L.z, al = rx * L.dx + rz * L.dz, ac = Math.abs(rx * L.dz - rz * L.dx);
        return (1 - sstep(230, 300, ac)) * sstep(-420, -300, al);
      },
      disp: (x, y, z, disp) => {
        const rx = x - L.x, rz = z - L.z, al = rx * L.dx + rz * L.dz, ac = Math.abs(rx * L.dz - rz * L.dx);
        // chute behind the falling water stays recessed; shoulders either side stand proud
        const chute = sstep(ch.gully(y) * 0.9, ch.gully(y) + 10, ac);
        return al > -60 ? disp * mix1(0.1, chute) : disp * mix1(0.2, sstep(st.width, st.width * 3, ac));
      },
    });
  }
  return regions;
}
const mix1 = (a, t) => a + (1 - a) * sat(t);
