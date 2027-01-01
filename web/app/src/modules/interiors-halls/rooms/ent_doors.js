// Hero door leaves for the Entrance Hall.
import { PROF, TURN, spline, bez, qbez, arc2, circle2, foil, offset2, outlineTop, v2, v3, lerp, clamp, PI, TAU, opening } from '../kit.js';
import { circleCW, cusps } from '../arch.js';
import { defineMats, resample, rosette, rectP } from './ent_kit.js';

/** Flat iron strap along a 2D path. */
function strap(k, pts, w, z, t = 0.025, taper) {
  const pr = [[-w / 2, -0.005], [-w / 2, t * 0.6], [-w * 0.35, t], [w * 0.35, t], [w / 2, t * 0.6], [w / 2, -0.005]];
  k.sweep(pr, pts.map(([x, y]) => [x, y, z]), { ref: [0, 0, 1], inside: [0, 0], scale: taper ? (u) => [taper(u), 1] : 1, crease: 50 });
}
function stud(k, x, y, z, r = 0.03) {
  const a = [x - r, y, z], b = [x, y + r, z], c = [x + r, y, z], d = [x, y - r, z], t = [x, y, z + r * 0.8];
  k.face(a, b, t, null, [-1, 1, 1]); k.face(b, c, t, null, [1, 1, 1]); k.face(c, d, t, null, [1, -1, 1]); k.face(d, a, t, null, [-1, -1, 1]);
}
function scroll(k, x, y, r, a0, dir, z, w, turns = 1.25) {
  // starts at (x,y) heading along a0 and curls inward
  const pts = [], n = 14; let px = x, py = y, a = a0;
  for (let i = 0; i <= n; i++) {
    pts.push([px, py]);
    const rr = r * (1 - (i / n) * 0.75), da = (turns * TAU) / n;
    px += Math.cos(a) * rr * da; py += Math.sin(a) * rr * da; a += dir * da;
  }
  strap(k, pts, w, z, 0.02, (u) => 1 - u * 0.6);
  const e = pts[n]; k.ell(e[0], e[1], z + 0.012, w * 0.45, w * 0.45, 0.015, 6);
  return pts;
}
function fleur(k, x, y, s, ang, z) {
  k.tf(x, y, z, [0, 0, ang], () => {
    k.slab([[0, -0.1 * s], [0.3 * s, -0.16 * s], [0.5 * s, -0.1 * s], [1.0 * s, 0], [0.5 * s, 0.1 * s], [0.3 * s, 0.16 * s], [0, 0.1 * s]], -0.005, 0.028, { bevel: 0.01 });
    for (const e of [-1, 1]) {
      const p = qbez([0.15 * s, 0], [0.45 * s, e * 0.45 * s], [0.15 * s, e * 0.55 * s], 6);
      strap(k, p, 0.14 * s, 0, 0.024, (u) => 1.2 - u * 0.8);
    }
  });
}
function ringHandle(k, x, y, z, r, mat = 'ent_wrought') {
  k.m(mat);
  k.tf(x, y, z, 0, () => {
    k.slab(foil(0, 0, r * 1.25, 8, 0.18, 4), -0.005, 0.025, { bevel: 0.01 });
    k.tf(0, 0, 0.02, [PI / 2, 0, 0], () => k.lathe2(0, 0, 0, [[r * 0.8, 0], [r * 0.7, r * 0.12], [r * 0.45, r * 0.2], [r * 0.35, r * 0.4], [0, r * 0.5]], { seg: 16 }));
    k.tf(0, -r * 0.75, r * 0.38, [PI / 2 - 0.12, 0, 0], () => k.torus(0, 0, 0, r, r * 0.13, 24, 8, { mod: (a) => 1 + 0.012 * Math.sin(a * 16) }));
    k.rb(0, -r * 1.8, 0.02, r * 0.5, r * 0.4, 0.05, 0.015);
  });
}

/** Build one leaf in a canonical frame: hinge at x=0, free edge at x=w, +z = swing side. */
function leafFrame(k, sgn, side, fn) {
  // canonical x runs hinge->free. For sgn=-1 mirror via a rotation-free remap.
  const sx = sgn * side;
  if (sx > 0) k.tf(0, 0, 0, side > 0 ? 0 : PI, fn);
  else k.tf(0, 0, 0, side > 0 ? 0 : PI, fn, [-1, 1, 1]);
}

function boards(k, w, top, z, mat, bw = 0.3) {
  const R = k.R, n = Math.max(3, Math.round(w / bw));
  for (let i = 0; i < n; i++) {
    const a = (w * i) / n + 0.006, b = (w * (i + 1)) / n - 0.006, m = (a + b) / 2;
    const v = 0.72 + R() * 0.28; k.m(mat, v, v * (0.97 + R() * 0.03), v * 0.95); k.jitterUV();
    const q = [[a, 0.02], [b, 0.02], [b, top(b) - 0.01], [m, top(m) - 0.01], [a, top(a) - 0.01]];
    k.slab(q, z - 0.01, z + 0.015 + R() * 0.008, { bevel: 0.012, uvf: (p) => [p[0], p[1]] });
  }
  k.uvOff = [0, 0];
}

function frontLeaf(k, poly, w, top, sgn) {
  const T = 0.2;
  k.m('ent_door', 0.6); k.slab(poly.map(([x, y]) => [x * sgn, y]), -T / 2, T / 2, { back: true, bevel: 0.02 });
  const H = top(w - 0.01), S = top(0.01);
  for (const side of [1, -1]) leafFrame(k, sgn, side, () => {
    const z = T / 2, zi = z + 0.02;
    boards(k, w, top, z, 'ent_door', 0.33);
    // perimeter frame of heavier oak
    const edge = []; for (let i = 0; i <= 16; i++) { const x = lerp(0.12, w - 0.12, i / 16); edge.push([x, top(x) - 0.13]); }
    k.m('ent_door', 0.8);
    k.rb(0.13, S / 2, z + 0.03, 0.24, S - 0.04, 0.05, 0.015, 1, 'z');
    k.rb(w - 0.13, (H - 0.2) / 2, z + 0.03, 0.24, H - 0.24, 0.05, 0.015, 1, 'z');
    k.rb(w / 2, 0.16, z + 0.03, w - 0.5, 0.28, 0.05, 0.015, 1, 'z');
    strap(k, edge, 0.24, z + 0.01, 0.045);
    // wicket door outline on one leaf
    const wicket = sgn > 0;
    k.m('ent_wrought');
    const zf = z + 0.055;
    // edge binding
    strap(k, [[0.06, 0.05], [0.06, S], ...edge.slice(1, -1).map(([x, y]) => [x, y + 0.06]), [w - 0.06, top(w - 0.06) - 0.12], [w - 0.06, 0.05]], 0.1, zf, 0.015);
    strap(k, [[0.05, 0.08], [w - 0.05, 0.08]], 0.1, zf, 0.015);
    for (let y = 0.4; y < H - 0.5; y += 0.45) { stud(k, w - 0.06, y, zf + 0.012, 0.028); if (y < S) stud(k, 0.06, y, zf + 0.012, 0.028); }

    const levels = [0.75, 2.35, 3.95];
    levels.forEach((y, li) => {
      const L = w - 0.75;
      k.m('ent_wrought');
      strap(k, [[0.0, y], [L * 0.5, y], [L, y]], 0.2, zi + 0.035, 0.03, (u) => 1.15 - u * 0.6);
      fleur(k, L - 0.05, y, 0.42, 0, zi + 0.035);
      for (let x = 0.2; x < L - 0.1; x += 0.3) stud(k, x, y, zi + 0.062, 0.035);
      // C-scrolls at the hinge
      for (const e of [-1, 1]) {
        const c = bez([0.75, y], [0.2, y + e * 0.1], [0.25, y + e * 0.75], [0.85, y + e * 0.62], 10);
        strap(k, c, 0.09, zi, 0.025, (u) => 1.2 - u * 0.5);
        scroll(k, 0.85, y + e * 0.62, 0.16, -e * 0.2, -e, zi, 0.05);
        // branching scrolls
        for (const [f, r] of [[0.52, 0.2], [0.8, 0.14]]) {
          if (wicket && li === 0 && e > 0) continue;
          if (wicket && li === 1 && e < 0) continue;
          const x0 = L * f;
          const b = qbez([x0 - 0.15, y], [x0 + 0.05, y + e * r * 1.6], [x0 + r * 1.2, y + e * r * 2.1], 6);
          strap(k, b, 0.06, zi, 0.022, (u) => 1.1 - u * 0.3);
          scroll(k, x0 + r * 1.2, y + e * r * 2.1, r, -e * 0.1, -e, zi, 0.05);
          scroll(k, x0 - 0.02, y + e * r * 1.1, r * 0.6, e * 2.2, e, zi, 0.035, 1.0);
        }
      }
    });
    // upper field: great roundel with foliate ironwork
    const cx = w * 0.56, cy = S + 0.75, r = 0.62;
    k.m('ent_wrought');
    strap(k, [...circle2(cx, cy, r, 32), [cx + r, cy]], 0.09, zi, 0.03);
    strap(k, [...foil(cx, cy, r * 0.86, 8, 0.22, 5), foil(cx, cy, r * 0.86, 8, 0.22, 5)[0]], 0.05, zi, 0.025);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; strap(k, [[cx + Math.cos(a) * 0.15, cy + Math.sin(a) * 0.15], [cx + Math.cos(a) * r, cy + Math.sin(a) * r]], 0.04, zi, 0.02); stud(k, cx + Math.cos(a + 0.39) * r, cy + Math.sin(a + 0.39) * r, zi + 0.028, 0.035); }
    k.m('bronze'); rosette(k, cx, cy, zi, 0.24, 8);
    k.m('ent_wrought');
    strap(k, [[cx, cy + r], [cx + 0.3, cy + r + 0.6], [w - 0.6, top(w - 0.6) - 0.9]], 0.07, zi, 0.025, (u) => 1 - u * 0.5);
    fleur(k, w - 0.6, top(w - 0.6) - 0.9, 0.35, 1.25, zi);
    for (const e of [-1, 1]) scroll(k, cx + 0.22, cy + r + 0.45, 0.16, e > 0 ? 0.3 : 2.2, e > 0 ? -1 : 1, zi, 0.045);
    // nail field
    for (let y = 0.5; y < H - 0.6; y += 0.4) for (let x = 0.5; x < w - 0.4; x += 0.33) {
      if (y > top(x) - 0.45 || levels.some((l) => Math.abs(l - y) < 0.2) || Math.hypot(x - cx, y - cy) < r + 0.1) continue;
      if (wicket && x > 1.0 && x < 2.3 && y < 2.3) continue;
      stud(k, x, y, zi, 0.022);
    }
    if (wicket) {
      const wo = opening(1.15, 2.05, 'rise', 0.6, 8).map(([x, y]) => [x + 1.65, y + 0.12]);
      k.m('black'); strap(k, wo, 0.03, zi - 0.005, 0.012);
      k.m('ent_wrought'); strap(k, offset2(wo, -0.07), 0.07, zi, 0.02);
      for (const y of [0.5, 1.5]) { strap(k, [[1.1, y], [1.9, y]], 0.09, zi, 0.025, (u) => 1 - u * 0.5); fleur(k, 1.88, y, 0.18, 0, zi); }
      ringHandle(k, 2.02, 1.05, zi, 0.09);
    }
    ringHandle(k, w - 0.5, wicket ? 2.95 : 1.6, zi + 0.01, 0.2, 'bronze');
    if (side > 0 && !wicket) { // draw bar brackets on the inside
      k.m('ent_wrought');
      for (const x of [0.6, w - 1.0]) { k.rb(x, 3.15, zi + 0.02, 0.16, 0.5, 0.04, 0.01); k.rb(x, 3.05, zi + 0.12, 0.1, 0.06, 0.2, 0.01); k.rb(x, 3.15, zi + 0.22, 0.1, 0.24, 0.04, 0.01); }
    }
    if (side > 0 && wicket) { k.m('ent_wrought'); k.rb(w - 0.3, 1.5, zi + 0.03, 0.3, 0.4, 0.06, 0.015); k.rb(w - 0.45, 1.62, zi + 0.08, 0.7, 0.07, 0.06, 0.015); }
  });
  // hinge knuckles
  k.m('ent_wrought');
  for (const y of [0.75, 2.35, 3.95]) { k.cyl(0, y - 0.22, 0, 0.07, 0.07, 0.44, 10, 3); k.ball(0, y + 0.25, 0, 0.06, 1, 8); }
}

function hallLeaf(k, poly, w, top, sgn) {
  const T = 0.14;
  k.m('ent_door2', 0.6); k.slab(poly.map(([x, y]) => [x * sgn, y]), -T / 2, T / 2, { back: true, bevel: 0.015 });
  const H = top(w - 0.01), S = top(0.01);
  for (const side of [1, -1]) leafFrame(k, sgn, side, () => {
    const z = T / 2, zf = z + 0.05;
    boards(k, w, top, z, 'ent_door2', 0.4);
    k.m('ent_door2', 0.9);
    const st = 0.2;
    k.rb(st / 2, S / 2, z + 0.03, st, S - 0.02, 0.06, 0.015, 1, 'z');
    k.rb(w - st / 2, (H - 0.15) / 2, z + 0.03, st, H - 0.17, 0.06, 0.015, 1, 'z');
    const edge = []; for (let i = 0; i <= 14; i++) { const x = lerp(0.1, w - 0.1, i / 14); edge.push([x, top(x) - 0.11]); }
    strap(k, edge, 0.2, z, 0.06);
    const rails = [0.2, 1.25, S - 0.1];
    for (const y of rails) k.rb(w / 2, y, z + 0.03, w - 2 * st + 0.02, 0.2, 0.058, 0.015, 1, 'z');
    // lower panels
    const iw = w - 2 * st, n = 3, pw = iw / n;
    for (let i = 0; i < n; i++) {
      const cx = st + pw * (i + 0.5);
      k.m('ent_door2', 0.85); k.rb(cx, 0.72, z + 0.03, pw - 0.1, 0.72, 0.04, 0.03, 1, 'z');
      k.m('gold_old'); rosette(k, cx, 0.72, z + 0.05, 0.16, 8);
      // tall traceried lights
      const y0 = 1.4, ph = S - 0.25 - y0, lw = pw - 0.1, rise = lw * 0.95;
      k.m('ent_door2', 1);
      k.tf(cx, y0, z + 0.015, 0, () => {
        const o = opening(lw, ph, 'rise', rise, 6);
        k.archMould(offset2(o, -0.05), PROF.roll(0.5), 0);
        cusps(k, 0, ph - rise, lw - 0.1, rise - 0.05, 0.035, 0.04, 0);
        k.m('carved_wood'); k.poly(offset2(o, -0.06).map(([x, y]) => [x, Math.max(0.02, y)]), 0.012);
      });
    }
    // head: half rose
    const hx = w - 0.05, hy = S + 0.05, R = Math.min(w - 0.5, H - S - 0.4);
    k.m('ent_door2', 1);
    for (const f of [1, 0.62]) k.tbar(arc2(hx, hy, R * f, PI, PI / 2 + 0.1, 12), 0.08, 0.06, z + 0.01);
    for (let i = 1; i < 5; i++) { const a = PI - (i / 5) * (PI / 2); k.tbar([[hx + Math.cos(a) * 0.2, hy + Math.sin(a) * 0.2], [hx + Math.cos(a) * R, hy + Math.sin(a) * R]], 0.06, 0.05, z + 0.01); }
    k.m('gold_old');
    for (let i = 0; i < 5; i++) { const a = PI - ((i + 0.5) / 5) * (PI / 2); if (i < 4) rosette(k, hx + Math.cos(a) * R * 0.81, hy + Math.sin(a) * R * 0.81, z + 0.02, 0.11, 6); }
    // gilded straps and studs
    for (const y of rails) {
      k.m('bronze'); strap(k, [[0, y], [w * 0.7, y]], 0.11, zf + 0.008, 0.02, (u) => 1.1 - u * 0.5); fleur(k, w * 0.7, y, 0.3, 0, zf + 0.008);
      k.m('gold_old'); for (let x = 0.15; x < w - 0.1; x += 0.28) stud(k, x, y, zf + (x < w * 0.7 ? 0.028 : 0.01), 0.03);
    }
    for (let y = 0.5; y < H - 0.4; y += 0.4) stud(k, w - 0.1, y, zf + 0.01, 0.028);
    ringHandle(k, w - 0.42, 1.62, z + 0.06, 0.17, 'gold_old');
  });
  k.m('bronze');
  for (const y of [0.2, 1.25, S - 0.1]) k.cyl(0, y - 0.16, 0, 0.05, 0.05, 0.32, 8, 3);
}

function pair(build, angle, inset = 0.02) {
  return ({ addLeaf, out, hw }) => {
    const inner = out.map(([x, y]) => [x * (1 - inset / hw), Math.max(0.015, y - inset * (y / 8))]);
    for (const sgn of [1, -1]) {
      const w = hw - inset - 0.008;
      const top = (x) => outlineTop(inner, -sgn * (hw - inset - clamp(x, 0.002, w)));
      const poly = [[0, 0.015]];
      for (let i = 0; i <= 20; i++) { const x = (w * i) / 20; poly.push([x, top(x)]); }
      poly.push([w, 0.015]);
      addLeaf((k) => build(k, poly, w, top, sgn), [-sgn * (hw - inset), 0, 0], { type: 'swing', a: -sgn * angle });
    }
  };
}

export function entranceDoors(W) {
  defineMats(W);
  const archway = { shape: 'round', noLeaf: true, noSurround: true, noPassage: true, owner: 'entrance_hall' };
  return {
    front_doors: { startOpen: true, owner: 'entrance_hall', swing: -1, leafAt: 0.1, noSurround: true, noPassage: true, custom: pair(frontLeaf, 1.75), speed: 0.9, prompt: '推开大门 Open the great doors' },
    great_hall_doors: { startOpen: true, owner: 'entrance_hall', swing: 1, leafAt: 0.2, noSurround: true, noPassage: true, custom: pair(hallLeaf, 1.55), speed: 1.0, prompt: '推开礼堂大门 Open' },
    door_658: { ...archway, shape: 'tudor' },
    door_696: { ...archway },
    door_700: { ...archway },
  };
}
