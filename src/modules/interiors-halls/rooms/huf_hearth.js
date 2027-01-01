// Hufflepuff common room: the badger mantelpiece and Helga's portrait.
import * as P from '../props.js';
import { arc2, bez, archHead } from '../kit.js';
import { lerp, PI, limb, latheZ, spline, smoothstep, cached } from './huf_util.js';
import { kettle } from './huf_furn.js';

/**
 * Carved badger. Built around the origin, facing +X (dir = ±1), relief depth along Z.
 * pose: 'dance' (upright), 'trot' (on all fours), 'sit'. h ≈ overall height.
 */
export function badger(k, o = {}) {
  const h = o.h || 0.4, dir = o.dir || 1, flat = o.flat ?? 0.55, wood = o.wood || 'huf_pale', pose = o.pose || 'dance', v = (o.v || 0) % 3, seg = o.seg || 10;
  const src = cached(`badger|${pose}|${v}|${flat}|${wood}|${seg}|${dir}`, (q) => badgerGeo(q, dir, flat, wood, pose, v, seg));
  k.put(src, o.x || 0, o.y || 0, o.z || 0, 0, h);
}
function badgerGeo(k, dir, flat, wood, pose, v, seg) {
  const sub = seg > 8 ? 3 : 2;
  k.tf(0, 0, 0, [0, dir > 0 ? 0 : PI, 0], () => {
    // after mirroring by rotation the visible side is -z
    const zs = dir > 0 ? 1 : -1, dk = 'huf_dark', dk2 = 'huf_dark';
    const L = (pts, mat = wood, tint = 1, sg = seg) => { k.m(mat === 'huf_dark' && pose === 'dance' ? 'huf_beam' : mat, tint); limb(k, pts.map(([x, y, z, r, r2]) => [x, y, z * zs, r, (r2 ?? r) * flat]), { seg: sg, sub }); };
    const E = (x, y, z, rx, ry, rz, mat = wood, tint = 1, rot = 0) => { k.m(mat, tint); k.tf(x, y, z * zs, [0, 0, rot], () => k.ell(0, 0, 0, rx, ry, rz * flat, seg, { rings: Math.max(4, seg >> 1) })); };
    const claws = (x, y, z, a) => { k.m('huf_dark'); for (let i = -1; i <= 1; i++) { const q = a + i * 0.3; k.rod([x, y, (z + i * 0.02) * zs], [x + Math.cos(q) * 0.045, y + Math.sin(q) * 0.045, (z + i * 0.025) * zs], 0.008, 3, 0.002); } };
    const head = (x, y, rot, sc = 1) => k.tf(x, y, 0, [0, 0, rot], () => {
      // long wedge-shaped skull in pale wood
      L([[-0.12, -0.01, 0, 0.1, 0.1], [-0.02, 0.01, 0, 0.12, 0.118], [0.09, 0.0, 0, 0.092, 0.088], [0.19, -0.025, 0, 0.052, 0.05], [0.25, -0.04, 0, 0.028, 0.03]], 'huf_face');
      for (const e of [-1, 1]) L([[0.2, -0.012, e * 0.034, 0.014, 0.02], [0.11, 0.022, e * 0.066, 0.032, 0.034], [0.0, 0.045, e * 0.092, 0.044, 0.045], [-0.12, 0.03, e * 0.08, 0.04, 0.04]], 'huf_ebony', 1, 6);
      E(0.255, -0.036, 0, 0.028, 0.027, 0.034, 'huf_ebony');
      for (const e of [-1, 1]) { E(-0.07, 0.105, e * 0.07, 0.036, 0.036, 0.025, 'huf_face'); E(0.09, 0.03, e * 0.098, 0.012, 0.012, 0.012, 'gold_old'); }
    }, sc);

    if (pose === 'dance') {
      // three steps of a jig
      const J = [
        { lean: 0.12, hd: 0.35, knee: [0.2, 0.34], foot: [0.24, 0.16], el: [0.15, 0.66], paw: [0.24, 0.8], el2: [-0.14, 0.6], paw2: [-0.25, 0.66] },
        { lean: -0.1, hd: 0.05, knee: [0.16, 0.22], foot: [0.32, 0.2], el: [0.17, 0.54], paw: [0.29, 0.56], el2: [-0.12, 0.7], paw2: [-0.16, 0.84] },
        { lean: 0.02, hd: 0.5, knee: [0.2, 0.28], foot: [0.12, 0.14], el: [0.16, 0.62], paw: [0.27, 0.7], el2: [-0.15, 0.55], paw2: [-0.2, 0.44] },
      ][v];
      k.tf(0, 0, 0, [0, 0, J.lean], () => {
        L([[-0.04, 0.3, -0.07, 0.11], [0.03, 0.17, -0.08, 0.08], [-0.02, 0.07, -0.08, 0.06], [0.1, 0.045, -0.08, 0.045]], dk2);
        L([[0.0, 0.6, -0.1, 0.07], [...J.el2, -0.12, 0.058], [...J.paw2, -0.12, 0.048]], dk2);
        claws(J.paw2[0], J.paw2[1], -0.12, Math.atan2(J.paw2[1] - J.el2[1], J.paw2[0] - J.el2[0]));
        L([[-0.15, 0.3, 0, 0.06], [-0.25, 0.28, 0, 0.055], [-0.32, 0.33, 0, 0.02]]);
        // stout pear-shaped body flowing into the neck
        L([[-0.05, 0.2, 0, 0.1, 0.1], [-0.04, 0.32, 0, 0.215, 0.185], [0.01, 0.46, 0, 0.2, 0.17], [0.03, 0.6, 0, 0.145, 0.135], [0.05, 0.72, 0, 0.105, 0.1]]);
        E(0.1, 0.4, 0, 0.1, 0.15, 0.15, 'huf_wood2', 1, 0.1);
        head(0.06, 0.77, J.hd, 1.12);
        L([[0.0, 0.31, 0.1, 0.12], [...J.knee, 0.12, 0.085], [...J.foot, 0.12, 0.06], [J.foot[0] + 0.1, J.foot[1] - 0.01, 0.12, 0.045]], dk);
        claws(J.foot[0] + 0.12, J.foot[1] - 0.01, 0.12, 0.1);
        L([[0.03, 0.58, 0.12, 0.075], [...J.el, 0.14, 0.06], [...J.paw, 0.14, 0.05]], dk);
        claws(J.paw[0], J.paw[1], 0.14, Math.atan2(J.paw[1] - J.el[1], J.paw[0] - J.el[0]));
      });
    } else if (pose === 'trot') {
      L([[0.25, 0.35, -0.1, 0.1], [0.36, 0.18, -0.1, 0.07], [0.42, 0.05, -0.1, 0.055]], dk2);
      L([[-0.3, 0.35, -0.1, 0.12], [-0.42, 0.18, -0.1, 0.07], [-0.46, 0.05, -0.1, 0.055]], dk2);
      L([[-0.5, 0.45, 0, 0.07], [-0.65, 0.42, 0, 0.06], [-0.75, 0.36, 0, 0.02]]);
      L([[-0.52, 0.42, 0, 0.12, 0.12], [-0.35, 0.46, 0, 0.25, 0.24], [-0.05, 0.48, 0, 0.27, 0.26], [0.25, 0.45, 0, 0.22, 0.21], [0.42, 0.43, 0, 0.15, 0.15]]);
      head(0.5, 0.44, -0.15, 1.7);
      L([[0.22, 0.38, 0.12, 0.12], [0.2, 0.18, 0.13, 0.075], [0.24, 0.05, 0.13, 0.06], [0.32, 0.04, 0.13, 0.04]], dk);
      claws(0.34, 0.04, 0.13, -0.2);
      L([[-0.33, 0.4, 0.13, 0.15], [-0.28, 0.18, 0.14, 0.08], [-0.32, 0.05, 0.14, 0.06], [-0.24, 0.04, 0.14, 0.04]], dk);
      claws(-0.22, 0.04, 0.14, -0.2);
    } else { // sit, facing +x
      L([[-0.1, 0.1, 0, 0.06], [-0.28, 0.06, 0, 0.05], [-0.36, 0.08, 0, 0.02]]);
      L([[-0.05, 0.08, 0, 0.16, 0.18], [-0.05, 0.25, 0, 0.24, 0.23], [0.0, 0.45, 0, 0.19, 0.18], [0.05, 0.62, 0, 0.13, 0.13], [0.08, 0.7, 0, 0.1, 0.1]]);
      head(0.1, 0.76, 0.05, 1.25);
      for (const e of [-1, 1]) {
        E(-0.02, 0.16, e * 0.17, 0.17, 0.14, 0.09);
        L([[0.08, 0.06, e * 0.17, 0.05], [0.24, 0.045, e * 0.17, 0.045]], dk);
        L([[0.08, 0.52, e * 0.12, 0.065], [0.17, 0.3, e * 0.11, 0.05], [0.19, 0.06, e * 0.1, 0.045], [0.25, 0.04, e * 0.1, 0.035]], dk);
      }
    }
  });
}

/** Front-facing badger mask for keystones and roundels. */
export function badgerMask(k, s = 0.2) {
  k.put(cached('mask', (k) => {
    // one sculpted head; the stripes are laid over the same surface
    const prof = [[0.85, 0.3, 0.15], [0.6, 0.72, 0.4], [0.25, 0.8, 0.5], [-0.1, 0.62, 0.56], [-0.45, 0.38, 0.62], [-0.75, 0.22, 0.64], [-0.88, 0.05, 0.6]];
    const sm = spline(prof, 4);
    const at = (v) => { const f = Math.min(sm.length - 1.001, Math.max(0, v * (sm.length - 1))), i = Math.floor(f), t = f - i; return sm[i].map((a, j) => lerp(a, sm[i + 1][j], t)); };
    const S = (a, v, g = 1) => { const [y, w, d] = at(v); return [Math.sin(a) * w * g, y, Math.cos(a) * d * g - 0.05]; };
    k.m('huf_face');
    k.surf(16, 12, (u, v) => S(lerp(-1.9, 1.9, u), v), { face: [0, 0, 1], uv: [1, 1], pen: (u) => k.occ(0.7 + 0.3 * Math.sin(u * PI)) });
    k.m('huf_ebony');
    for (const e of [-1, 1]) {
      k.surf(4, 10, (u, v) => { const vv = lerp(0.04, 0.8, v), c = lerp(0.62, 0.5, v), w = 0.3 * Math.sin(Math.min(1, 0.25 + v) * PI * 0.98) + 0.04; return S(e * (c + (u - 0.5) * 2 * w), vv, 1.03); }, { face: [e * 0.5, 0, 1], uv: [0.3, 1] });
      const p = S(e * 0.56, 0.42, 1.03);
      k.m('gold_old'); k.ball(p[0], p[1], p[2], 0.06, 1, 8, { rings: 4 });
      k.m('huf_face'); k.ell(e * 0.62, 0.68, 0.08, 0.2, 0.2, 0.1, 10, { rings: 5 });
      k.m('huf_ebony'); k.ell(e * 0.62, 0.66, 0.15, 0.12, 0.12, 0.06, 8, { rings: 4 });
    }
    k.ell(0, -0.76, 0.58, 0.2, 0.14, 0.12, 10, { rings: 5 });
  }), 0, 0, 0, 0, s);
}

function carvedLeaf(k, x, y, z, a, L, w = 0.35) {
  k.tf(x, y, z, [0, 0, a], () => k.surf(4, 6, (u, v) => { const q = u * 2 - 1, ww = L * w * Math.sin(Math.min(1, v) * PI) * (1 + 0.15 * Math.sin(v * 16)); return [v * L, q * ww, (1 - Math.abs(q)) * L * 0.12 * Math.sin(v * PI) + 0.002]; }, { face: [0, 0, 1], uv: [0.1, L] }));
}
function vineRun(k, x0, x1, y, z, amp = 0.06) {
  const n = Math.max(2, Math.round(Math.abs(x1 - x0) / 0.3)), pts = [];
  for (let i = 0; i <= n * 6; i++) { const t = i / (n * 6); pts.push([lerp(x0, x1, t), y + Math.sin(t * n * PI) * amp, z]); }
  k.pipe(pts, 0.012, 5);
  for (let i = 0; i < n * 2; i++) { const t = (i + 0.5) / (n * 2), s = Math.sign(x1 - x0); carvedLeaf(k, lerp(x0, x1, t), y + Math.sin(t * n * PI) * amp, z, (s > 0 ? 0 : PI) + (i % 2 ? 0.7 : -0.7), 0.11); }
}

/**
 * The hearth. Origin on the floor at the back plane, +Z into the room.
 * Returns anchor points in local coords.
 */
export function hearth(k, o = {}) {
  const ow = 1.6, oh = 1.06, rise = 0.48, D = 0.72, jamb = 0.52, W = ow + jamb * 2, hw = W / 2;
  const fz0 = 1.24, fz1 = 1.7, top = 1.84;
  const open = [[-ow / 2, 0], ...archHead(ow, 'ell', rise, 12).map(([x, y]) => [x, y + oh - rise]), [ow / 2, 0]];

  // hearthstone with a bowed front
  k.m('huf_hearth');
  const hs = [[-hw - 0.25, -0.3], [-hw - 0.25, D + 0.3], ...arc2(0, D + 0.3, hw + 0.25, PI, 0, 16, 0.4).slice(1, -1), [hw + 0.25, D + 0.3], [hw + 0.25, -0.3]];
  k.prism(hs, 0, 0.07, { bevel: 0.02 });

  // body: stone core faced with tiles
  k.m('huf_tile');
  k.wall(-ow / 2 - 0.2, 0.07, ow / 2 + 0.2, fz0, [{ pts: open.map(([x, y]) => [x, y || -0.01]) }], { z: D - 0.04 });
  // firebox
  const back = open.map(([x, y]) => [x * 0.78, y * 0.96]);
  k.m('huf_brick', 0.4); k.reveal(open, D - 0.04, back, 0.05, { aoA: 0.9, aoB: 0.55 });
  k.m('soot'); k.poly(back, 0.05);
  k.m('soot', 0.8); k.slab([[-0.4, 0.1], [-0.4, 0.6], ...arc2(0, 0.6, 0.4, PI, 0, 10, 0.25).slice(1, -1), [0.4, 0.6], [0.4, 0.1]], 0.05, 0.08, { bevel: 0.01 });
  // copper architrave around the opening
  k.m('huf_copper', 0.85);
  k.mould(open.map(([x, y]) => [x, Math.max(0.07, y)]), [[-0.01, -0.06], [0, 0.02], [0.03, 0.045], [0.06, 0.03], [0.08, 0.05], [0.12, 0.04], [0.13, -0.01]], D - 0.04, { inside: [0.06, -0.1], crease: 55 });

  // jambs
  for (const s of [-1, 1]) {
    const x = s * (ow / 2 + 0.2 + (jamb - 0.2) / 2 + 0.02), jw = jamb - 0.16;
    k.m('huf_wood2'); k.jitterUV();
    k.rb(x, fz0 / 2 + 0.03, (D - 0.3) / 2 + 0.02, jw, fz0 - 0.06, D + 0.34, 0.02);
    k.m('huf_wood');
    k.rb(x, 0.17, D + 0.02, jw + 0.08, 0.22, 0.2, 0.025, 2);
    k.rb(x, 0.3, D + 0.02, jw + 0.03, 0.05, 0.16, 0.015);
    // recessed panel with a climbing vine
    k.m('huf_dark'); k.rb(x, 0.74, D + 0.045, jw - 0.12, 0.74, 0.02, 0.005);
    k.m('huf_wood');
    for (const e of [-1, 1]) k.turn(x + e * (jw / 2 - 0.035), 0.33, D + 0.06, 0.035, 0.84, [[1, 0], [1.2, 0.04], [0.8, 0.08], [1.1, 0.3], [0.75, 0.6], [0.7, 0.9], [1.1, 0.95], [1.1, 1]], 10);
    k.tf(x, 0.4, D + 0.06, [0, 0, PI / 2], () => { k.m('huf_pale'); vineRun(k, 0, 0.66, 0, 0, 0.05); });
    // console bracket
    k.m('huf_wood');
    k.tf(x, fz0, D, -PI / 2, () => k.slab([[-0.05, 0.02], [0.2, 0.02], ...bez([0.2, -0.04], [0.2, -0.16], [0.06, -0.1], [0.04, -0.3], 8), [-0.05, -0.3]], -jw / 2 + 0.04, jw / 2 - 0.04, { back: true, bevel: 0.015 }));
  }
  k.uvOff = [0, 0];
  // spandrel infill behind tiles
  k.m('huf_wood2');
  for (const s of [-1, 1]) k.bx(s * (ow / 2 + 0.1), fz0 / 2, D / 2 - 0.2, 0.2, fz0, D + 0.3, 'Z');
  k.bx(0, (oh + fz0) / 2 + 0.02, D / 2 - 0.2, ow, fz0 - oh, D + 0.3, 'Z');

  // frieze of dancing badgers
  const fw = W + 0.1;
  k.m('huf_wood2'); k.rb(0, (fz0 + fz1) / 2, (D - 0.3) / 2 + 0.08, fw, fz1 - fz0, D + 0.46, 0.015);
  const fzf = D + 0.16;
  k.m('huf_dark'); k.occ(0.85); k.rectXY(-fw / 2 + 0.08, fz0 + 0.05, fw / 2 - 0.08, fz1 - 0.04, fzf + 0.002); k.pen();
  k.m('huf_wood');
  k.rb(0, fz0 + 0.025, fzf + 0.02, fw + 0.04, 0.06, 0.08, 0.015);
  for (const s of [-1, 1]) k.rb(s * (fw / 2 - 0.04), (fz0 + fz1) / 2, fzf + 0.02, 0.09, fz1 - fz0, 0.08, 0.015);
  const fy = fz0 + 0.055, fh = 0.37;
  // central roundel with mask
  k.m('huf_wood'); latheZ(k, 0, (fz0 + fz1) / 2, fzf, [[0.2, 0], [0.21, 0.04], [0.18, 0.06], [0.16, 0.03], [0, 0.03]], { seg: 28, crease: 60 });
  k.m('huf_ebony'); latheZ(k, 0, (fz0 + fz1) / 2, fzf + 0.031, [[0.16, 0], [0, 0]], { seg: 28 });
  k.tf(0, (fz0 + fz1) / 2, fzf + 0.03, 0, () => badgerMask(k, 0.15));
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const x = s * (0.4 + i * 0.345);
    badger(k, { x, y: fy, z: fzf + 0.03, h: fh, dir: i === 1 ? s : -s, v: i + (s > 0 ? 1 : 0), flat: 0.45, seg: 8 });
    if (i < 2) { k.m('huf_wood'); carvedLeaf(k, x + s * 0.172, fy + 0.3, fzf, -PI / 2 - 0.5, 0.08); carvedLeaf(k, x + s * 0.172, fy + 0.3, fzf, -PI / 2 + 0.5, 0.08); k.m('huf_copper2'); k.ball(x + s * 0.172, fy + 0.31, fzf + 0.01, 0.016, 1, 6); }
  }
  // cornice and shelf
  k.m('huf_wood');
  const cpath = [[-fw / 2, fz1 - 0.02, -0.2], [-fw / 2, fz1 - 0.02, fzf + 0.04], [fw / 2, fz1 - 0.02, fzf + 0.04], [fw / 2, fz1 - 0.02, -0.2]];
  k.courseAlong(cpath, [[0, 0], [0.02, 0.03], [0.05, 0.04], [0.08, 0.09], [0.1, 0.1], [0.1, -0.05]], { side: 1 });
  for (let i = 0; i < 26; i++) k.bx(lerp(-fw / 2 + 0.06, fw / 2 - 0.06, i / 25), fz1 + 0.035, fzf + 0.085, 0.05, 0.04, 0.04, 'z');
  k.m('huf_wood'); k.jitterUV();
  k.rb(0, top - 0.035, (fzf + 0.16 - 0.3) / 2, fw + 0.3, 0.07, fzf + 0.46, 0.025, 2);
  k.uvOff = [0, 0];

  // chimney breast and overmantel
  const bw = 2.5, bd = 0.42, H = o.H || 4.4;
  k.m('huf_stone');
  k.gridXY(-bw / 2, top, bw / 2, H, bd, 6, 6, (x, y) => k.occ(lerp(0.7, 1, smoothstep(0, 0.5, y - top))));
  k.pen();
  for (const s of [-1, 1]) k.rectZY(-0.4, top, bd, H, (s * bw) / 2, s);

  // arched overmantel frame
  const pw = 1.08, ph = 1.28, py = top + 0.2; // portrait bottom
  const archOut = (w, h, y0, r) => [[-w / 2, y0], ...archHead(w, 'ell', r, 12).map(([x, y]) => [x, y + y0 + h - r]), [w / 2, y0]];
  const inner = archOut(pw, ph, py, 0.36);
  k.m('huf_wood2');
  k.slab(archOut(pw + 0.5, ph + 0.36, top, 0.55), bd - 0.02, bd + 0.05, { bevel: 0.02 });
  // portrait, cropped from the square canvas without stretching
  const sc = ph / 0.93; // metres per canvas unit
  k.m('huf_helga'); k.uvOff = [0, 0];
  k.poly(inner, bd + 0.06, 1, ([x, y]) => [0.5 + x / sc, 0.03 + (y - py) / sc]);
  k.m('gilt');
  k.mould(inner, [[-0.01, 0.0], [0, 0.03], [0.025, 0.045], [0.045, 0.03], [0.07, 0.06], [0.1, 0.065], [0.12, 0.03], [0.12, 0]], bd + 0.05, { loop: true, inside: [0.06, -0.05], crease: 55 });
  k.m('huf_wood');
  k.mould(archOut(pw + 0.3, ph + 0.27, top, 0.48), [[0, 0], [0.02, 0.05], [0.06, 0.07], [0.1, 0.04], [0.11, -0.05]], bd + 0.05, { inside: [0.05, -0.1], crease: 55 });
  // panelled pilasters flanking the portrait, each crowned by a dancing badger
  for (const s of [-1, 1]) {
    const x = s * (pw / 2 + 0.4);
    k.m('huf_wood2'); k.rb(x, top + 0.5, bd + 0.06, 0.24, 1.0, 0.14, 0.015);
    k.m('huf_wood'); k.rb(x, top + 0.07, bd + 0.09, 0.3, 0.14, 0.2, 0.02);
    k.m('huf_dark'); k.rb(x, top + 0.55, bd + 0.13, 0.14, 0.7, 0.01, 0.004);
    k.tf(x, top + 0.24, bd + 0.14, [0, 0, PI / 2], () => { k.m('huf_pale'); vineRun(k, 0, 0.6, 0, 0, 0.03); });
    k.m('huf_wood'); k.rb(x, top + 0.98, bd + 0.1, 0.28, 0.06, 0.22, 0.015); k.rb(x, top + 1.04, bd + 0.12, 0.36, 0.06, 0.28, 0.015);
    badger(k, { x, y: top + 1.07, z: bd + 0.14, h: 0.44, dir: -s, v: s > 0 ? 1 : 0, flat: 0.8, wood: 'huf_pale' });
  }
  // crest above the frame
  const cyTop = top + ph + 0.36;
  k.m('huf_wood');
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) carvedLeaf(k, s * 0.08, cyTop - 0.02 - i * 0.03, bd + 0.08, (s > 0 ? 0 : PI) + s * (0.5 - i * 0.35), 0.3 - i * 0.03);
  k.tf(0, cyTop + 0.02, bd + 0.08, 0, () => { k.m('huf_copper'); latheZ(k, 0, 0, -0.04, [[0.17, 0], [0.17, 0.05], [0.14, 0.07], [0, 0.06]], { seg: 24 }); k.tf(0, 0, 0.02, 0, () => badgerMask(k, 0.13)); });

  // fire
  P.fireLogs(k, 0, 0.07, 0.36, 1.0);
  k.mark('fire', 0, 0.15, 0.38, { w: 1.15, h: 0.8, d: 0.36, light: o.light ?? 26, r: 8, off: 1.1 });
  // copper fender
  k.m('huf_copper');
  const fpath = []; for (let i = 0; i <= 20; i++) { const a = lerp(PI, 0, i / 20); fpath.push([Math.cos(a) * 1.15, 0.07, D + 0.22 + Math.sin(a) * 0.3]); }
  k.sweep([[-0.015, 0], [0.015, 0], [0.015, 0.1], [0.03, 0.12], [0.02, 0.14], [-0.02, 0.14], [-0.03, 0.12], [-0.015, 0.1]], fpath, { ref: [0, 1, 0], closed: true, caps: true, crease: 60 });
  for (const p of [fpath[0], fpath[20]]) { k.cyl(p[0], 0.07, p[2], 0.025, 0.02, 0.2, 8); k.ball(p[0], 0.3, p[2], 0.04, 1, 10); }
  // kettle on a trivet
  k.m('iron'); k.torus(0.62, 0.3, 0.62, 0.1, 0.012, 12, 4); for (let i = 0; i < 3; i++) { const a = i * 2.1; k.rod([0.62 + Math.cos(a) * 0.1, 0.3, 0.62 + Math.sin(a) * 0.1], [0.62 + Math.cos(a) * 0.12, 0.07, 0.62 + Math.sin(a) * 0.12], 0.01, 4); }
  kettle(k, 0.62, 0.31, 0.62, 1.0, 2.6);
  // fire irons
  k.tf(-1.25, 0.07, D + 0.42, 0.4, () => {
    k.m('iron'); k.cyl(0, 0, 0, 0.1, 0.08, 0.03, 12); k.rod([0, 0, 0], [0, 0.7, 0], 0.012, 6); k.torus(0, 0.62, 0, 0.07, 0.008, 12, 3);
    k.m('huf_copper2'); k.ball(0, 0.73, 0, 0.035, 1.2, 8);
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.5, x = Math.cos(a) * 0.07, z = Math.sin(a) * 0.07; k.m('iron'); k.rod([x, 0.12, z], [x, 0.62, z], 0.007, 4); k.m('huf_copper2'); k.ball(x, 0.66, z, 0.02, 1.4, 6); }
  });

  k.mark('col', 0, 0, D / 2 + 0.05, { sx: W + 0.2, sy: 2.5, sz: D + 0.3 });
  return { top, shelfZ: fzf - 0.04, W: fw, D, portrait: [0, py + ph / 2, bd + 0.06] };
}
