import { Geo, K, chainSkin, cardShape, pointShape, roundShape } from '../core/geo.js';
import { wrapField, Sculpt, fieldOf, exitOut } from '../core/sdf.js';
import { quadRig } from './quad.js';
import { Body, eye, loftLeg, legSkin, skinSegs } from './body.js';
import { equineDef, sculptBarrel, equineLegs, equineSkin, horseTail } from './equine.js';
import { layoutWing, loftShell, buildWing, buildToes } from '../birds/wing.js';
import { poseWing, foldMorph } from '../birds/birdPose.js';
import { add, sub, mul, mad, norm, mix3, cross, dot, len, ortho, lerp, smooth, gauss, sat, clamp, rng, jitterCol, curve, spline, noise3, TAU, PI } from '../core/util.js';

// lance-shaped hackle
const hackle = (v) => (0.5 + 0.5 * smooth(0, 0.3, v)) * Math.max(0.12, v > 0.4 ? 1 - ((v - 0.4) / 0.6) ** 1.7 : 1);

export function buildHippogriff(lods = [0, 1, 2], extra) {
  const o = { girth: 1.0, neck: 1, leg: 1.0, noFront: true, tune: { graze: 1.9, grazeHead: -0.9, grazeExt: 0.3, neckW: [0.45, 0.3, 0.25], headComp: 0.8, bowPitch: 0.28, bowNeck: 0.85, bowHead: 0.35, flyNeck: 0.8, flyHead: 0.05,
    flyF: [0, -0.3, 0.1], flyFoldF: 1.5, tailFly: 1.2, nod: 0.07, lieF: [0, 0.06, 0.3], lieFoldF: 2.4,
    // forelegs folded under the breast like a raptor's, hind legs drawn up and trailing
    tuckF: [[-0.05, -0.55, -0.85], [-0.08, -0.5, 0.85], [-0.05, -0.15, -1], [0, -0.3, -0.95]],
    tuckH: [[0, -0.7, 0.7], [0, -0.4, -0.92], [0, -0.15, -1], [0, -0.25, -1]] } };
  const D = equineDef(o);
  delete D.jaw;
  D.neck = [[0, 1.38, 0.6], [0, 1.58, 0.79], [0, 1.78, 0.88]];
  D.head = [0, 1.95, 0.97]; D.nose = [0, 1.9, 1.5];
  // eagle foreleg: shoulder, elbow, ankle, foot, toe base
  D.fore = [[0.19, 1.12, 0.64], [0.2, 0.86, 0.5], [0.19, 0.5, 0.57], [0.19, 0.1, 0.63], [0.19, 0.0, 0.71]];
  const R = quadRig(D);
  const wk = 5.6, y = D.spine[1];
  const WR = { skel: R.skel, root: R.root };
  layoutWing(WR, { wing: wk, chord: 0.82, body: 1, bodyL: 1, point: 0.2 }, R.skel, { x0: 0.25, y0: y + 0.25, z0: 0.72, parent: 'chest', slot: 1, nP: 10, nS: 14, prefix: 'w' });
  R.extra = (poser, st) => {
    const b = { flap: st.flap, phase: st.wphase, bank: st.bank, sweep: st.sweep, flare: st.flare, glide: 0.06, amp: 0.6, fold: st.fold };
    const f = sat(st.fold - (st.spreadW || 0));
    poseWing(poser.pose, WR, b, 0, R.chest, R.root, 0.6, f); poseWing(poser.pose, WR, b, 1, R.chest, R.root, 0.6, f);
    poser.morph[0] = poser.morph[1] = foldMorph(f);
  };
  // the folded wing pose is derived while the geometry is built; a rig-only build is handed it
  if (!lods.length && extra?.fold) { WR.fold = extra.fold; return { rig: R, skel: R.skel, geos: [], radius: 4.5, extra }; }
  const B = new Body(R);
  const hc = [0, 2.02, 1.07], hs = 1.35;
  const HP = (x, y, z) => [x * hs, hc[1] + y * hs, hc[2] + z * hs], HR = (x, y, z) => [x * hs, y * hs, z * hs];
  sculptBarrel(B, D, o);
  // deep, keeled eagle breast tapering back into the horse barrel
  const front = (b) => {
    b.k(0.14).on(R.chest);
    b.ell([0, y - 0.01, 0.4], [0.28, 0.36, 0.44]);
    b.ell([0, y + 0.0, 0.64], [0.235, 0.31, 0.27]);
    b.ell([0, y - 0.2, 0.55], [0.15, 0.2, 0.3], { k: 0.12 });                 // keel
    b.ell2([0.12, y - 0.04, 0.7], [0.13, 0.22, 0.17], { k: 0.1 });            // pectorals
  };
  front(B);
  B.ell2([0.15, y + 0.2, 0.45], [0.12, 0.11, 0.25], { k: 0.12 });
  B.on(R.neck[0]).cone([0, y + 0.05, 0.55], [0, 1.5, 0.72], 0.25, 0.17, { k: 0.1 });
  const F = R.legs[0];
  B.on(F.b[0]).cone2(F.J[0], F.J[1], 0.14, 0.125, { k: 0.1 });
  B.cone2(F.J[1], mix3(F.J[1], F.J[2], 0.3), 0.12, 0.1, { k: 0.06, bone: F.b[1] });
  B.on(R.tail[0]).cone(add(D.tail[0], [0, -0.03, 0.08]), D.tail[1], 0.07, 0.045, { k: 0.06 });
  equineSkin(B, D, o);
  B.segs.push(...R.legs.slice(0, 2).flatMap((L) => [{ b: L.b[0], a: mix3(L.J[0], L.J[1], 0.4), c: L.J[1], r: 0.2, when: (p) => p[0] * L.sx > 0 }, { b: L.b[1], a: mix3(L.J[1], L.J[2], 0.15), c: L.J[2], r: 0.16, when: (p) => p[0] * L.sx > 0 }]));
  B.segs.find((s) => s.b === R.head).r = 0.24; for (const s of B.segs) if (R.neck.includes(s.b)) s.r *= 1.15;

  // ---- neck and head, wrapped so the plumage flows from the crown down to the breast
  const N = new Sculpt(); N.k = 0.08;
  N.chain([[0, y + 0.02, 0.5, 0.2, 0.95, 1.05], [0, 1.4, 0.66, 0.225, 0.95, 1.08], [0, 1.58, 0.8, 0.19, 0.95, 1.05], [0, 1.76, 0.885, 0.158, 0.97, 1.02], [0, 1.9, 0.96, 0.145, 1, 1], [...HP(0, -0.02, -0.04), 0.14, 1, 1]], { n: 14 });
  N.k = 0.05;
  // eagle skull: long, flat-crowned, narrowing toward the bill
  N.ell(HP(0, 0.0, -0.01), HR(0.118, 0.105, 0.16));
  N.ell(HP(0, 0.035, 0.04), HR(0.1, 0.07, 0.15));
  N.chain([[...HP(0, 0.0, 0.06), 0.1 * hs, 1.0, 0.95], [...HP(0, -0.005, 0.15), 0.078 * hs, 0.85, 1.05], [...HP(0, -0.01, 0.21), 0.06 * hs, 0.75, 1.1]], { n: 6 });
  N.ell2(HP(0.07, -0.055, 0.0), HR(0.055, 0.065, 0.11), { k: 0.05 });       // cheeks
  N.ell(HP(0, -0.07, 0.08), HR(0.06, 0.05, 0.1), { k: 0.05 });              // throat
  N.cone2(HP(0.045, 0.045, 0.17), HP(0.092, 0.06, 0.07), 0.026 * hs, 0.034 * hs, { k: 0.04 });   // brow mass
  N.ell2(HP(0.06, 0.062, 0.08), HR(0.05, 0.03, 0.09), { k: 0.04 });
  N.ell2(HP(0.118, 0.014, 0.1), HR(0.032, 0.028, 0.042), { k: 0.02, op: 'sub' });
  const nf = fieldOf(N);
  const nSpine = [[0, y + 0.02, 0.52], [0, 1.4, 0.66], [0, 1.58, 0.8], [0, 1.76, 0.885], [0, 1.9, 0.96], HP(0, -0.01, -0.03), HP(0, -0.005, 0.08), HP(0, -0.01, 0.2)];
  const NW = wrapField(nf, nSpine, { nt: 56, na: 40, maxR: 0.5, capA: 0.0, capB: 0.04, smooth: 1 });
  // t along NW: 0 chest .. 1 bill. theta 0 = +X, PI/2 = nape/crown
  const neckStops = [[0.0, R.chest], [0.16, R.neck[0]], [0.36, R.neck[1]], [0.52, R.neck[2]], [0.7, R.head]];
  const nSkin = (pen, t) => chainSkin(pen, t, neckStops);
  // coat masks shared by the wrapped skin and the loose feathers
  const nMask = (t, th) => {
    const top = Math.sin(th);
    const vent = smooth(0.2, -0.9, top) * 0.4 * smooth(0.95, 0.7, t) * smooth(0.2, 0.5, t);
    const acc = smooth(0.35, 0.9, t) * (0.6 + 0.4 * smooth(-0.5, 0.8, top));
    const lore = Math.max(smooth(0.88, 0.96, t) * smooth(0.9, 0.5, Math.abs(top)) * 0.4, gauss(t, 0.865, 0.04) * gauss(top, 0.15, 0.25) * 0.8);
    return [vent, acc, lore, 1 - smooth(0.8, 0.95, t) * 0.7];
  };

  // ---- wings
  const torsoOnly = new Body(R); sculptBarrel(torsoOnly, D, o); front(torsoOnly);
  const wrap = wrapField(torsoOnly.field, [[0, y + 0.05, -0.85], [0, y, -0.3], [0, y, 0.3], [0, y, 0.7]], { nt: 28, na: 32, maxR: 0.8, capA: 0.1, capB: 0.1, smooth: 2 });
  const shell0 = loftShell(wrap, { t0: 0.85, tEnd: 0.16, ext: 0.42, top: 1.25, bot: -0.55, thick: 0.09, k: 4, liftScale: 0.8, split: 0.8 });
  // give the folded wing a rounded shoulder and let the tips ride clear over the croup
  const shell = (a, b, lift = 0) => {
    const s = shell0(a, b, lift);
    const bulge = 0.05 * gauss(a, 0.28, 0.22) * Math.sin(sat(b) * PI) + 0.03 * smooth(0.6, 1, a);
    const p = mad(s.p, s.n, bulge);
    p[1] += 0.04 * smooth(0.65, 1.05, a);
    return { p, n: norm(add(s.n, [0, (0.5 - b) * 0.5, (0.25 - a) * 0.8 * smooth(0.3, 0, a)])) };
  };

  // the paler head colour runs on down the upper breast
  const breastAcc = () => 0;

  const geos = lods.map((lod) => {
    const g = new Geo(40000), rnd = rng('hippogriff'); g.mirrorCh = true;
    const Q = [1, 0.5, 0.26][lod], sg = (n, m = 4) => Math.max(m, Math.round(n * Q));
    g.kind(K.FUR, 1);
    const res = B.mesh(g, { h: [0.026, 0.045, 0.08][lod], aoDist: 0.25, attr: (pen, p, n, ao) => {
      pen.c = [smooth(0.1, -0.8, n[1]) * 0.7, breastAcc(p), 0, 1]; pen.e = [ao, 0, 0, 0];
    } });

    // ---- neck and head skin
    g.kind(K.PLUMAGE);
    const tpm = 2.6;
    // feathers get smaller toward the head
    const vAt = (t) => { let v = 0; const n = 20; for (let i = 0; i < n; i++) { const tt = 1 - ((i + 0.5) / n) * (1 - t); v += ((1 - t) / n) * NW.length * tpm * lerp(0.8, 2.2, smooth(0.4, 0.9, tt)); } return v; };
    const vTab = Array.from({ length: 65 }, (_, i) => vAt(i / 64));
    const vOf = (t) => { const f = sat(t) * 64, i = Math.min(63, f | 0); return lerp(vTab[i], vTab[i + 1], f - i); };
    const uOf = (t) => 3 * lerp(1, 1.0, t);
    g.patch(sg(32, 10), sg(48, 12), (u, v) => NW.point(v, -PI / 2 + u * TAU), {
      wrap: true, inside: (u, v) => NW.frame(v).c,
      uv: (u, v) => [u * uOf(v), vOf(v)],
      attr: (pen, u, v) => { nSkin(pen, v); pen.c = nMask(v, -PI / 2 + u * TAU); pen.e = [lerp(0.75, 1, smooth(0.1, 0.5, v)) * (1 - 0.3 * gauss(v, 0.86, 0.04) * gauss(Math.sin(u * TAU - PI / 2), 0.15, 0.2)), 0.3, 0, 0]; pen.param = tpm * lerp(0.8, 2.2, smooth(0.4, 0.9, v)); },
    });

    /** A feather lying on the wrapped neck, running from t toward the chest. */
    const lay = (t, th, L, W, o2 = {}) => {
      const dt = L / NW.length;
      const r = Math.max(0.05, NW.radius(t, th));
      const lift = o2.lift ?? 0.012, rise = o2.rise ?? 0.02, shape = o2.shape || hackle, drift = o2.drift || 0;
      g.kind(K.FEATHER, o2.sub ?? 11);
      const m = nMask(t, th);
      g.pen.c = [m[0], o2.acc ?? m[1], o2.dark ?? m[2], m[3]]; g.pen.e = [o2.ao ?? 1, rnd(), 0, o2.pale ?? 0.4]; g.pen.param = 0.3;
      const at = (x, v) => {
        const tt = t - v * dt, a = th + drift * v + (x * W * shape(v)) / r;
        const tc = Math.max(0.0, tt);
        let p = NW.point(tc, a); const n = NW.normal(tc, a);
        if (tt < 0) p = mad(p, NW.frame(0).T, tt * NW.length);
        return { p: mad(p, n, lerp(-0.006, lift, smooth(0, 0.3, v)) + rise * v * v - Math.abs(x) * W * 0.15), n };
      };
      const segs = o2.segs || (lod ? 2 : 3);
      g.patch(lod ? 1 : 2, segs, (u, v) => at(u * 2 - 1, v).p, {
        inside: (u, v) => NW.frame(Math.max(0, t - v * dt)).c, uv: (u, v) => [u * 2 - 1, v],
        normal: (u, v) => at(u * 2 - 1, v).n,
        attr: (pen, u, v) => nSkin(pen, Math.max(0, t - v * dt * 0.7)),
      });
    };
    if (lod < 2) {
      const rows = lod ? 9 : 20;
      for (let j = 0; j < rows; j++) {
        const t = lerp(0.9, 0.16, j / (rows - 1));
        const head = smooth(0.62, 0.75, t);
        const L = lerp(0.34, 0.1, smooth(0.15, 0.85, t)) * (lod ? 1.3 : 1);
        const W = L * lerp(0.3, 0.26, head);
        const circ = TAU * NW.radius(t, 0.3);
        const n = Math.max(5, Math.round(circ / (W * 1.5)));
        for (let i = 0; i < n; i++) {
          const th = ((i + (j % 2) * 0.5 + rnd.sym(0.25)) / n) * TAU - PI;
          const top = Math.sin(th), side = Math.abs(Math.cos(th));
          // keep the face around the eye and bill clear
          if (t > 0.8 && top < 0.75) continue;
          if (t > 0.76 && side > 0.6 && top > -0.2 && top < 0.6) continue;
          if (t > 0.72 && top < -0.5) continue;
          const nape = smooth(-0.2, 0.8, top);
          lay(t + rnd.sym(0.01), th, L * rnd.range(0.85, 1.2) * lerp(0.9, 1.25, nape), W * rnd.range(0.9, 1.15), {
            sub: nape > 0.4 || head > 0.5 ? 11 : 9, shape: nape > 0.4 || head > 0.5 ? hackle : roundShape,
            lift: 0.008 + 0.006 * rnd() + 0.012 * smooth(0.4, 0.2, t), rise: lerp(0.05, 0.01, smooth(0.15, 0.75, t)) * rnd.range(0.6, 1.4) * lerp(0.4, 1.2, nape), pale: 0.5,
          });
        }
      }
      // swept-back crest and nape plumes
      for (let i = 0; i < (lod ? 5 : 13); i++) {
        const u = (i / ((lod ? 5 : 13) - 1)) * 2 - 1, th = PI / 2 + u * 1.3;
        const p = NW.point(0.74 - Math.abs(u) * 0.03, th), n = NW.normal(0.74, th);
        g.kind(K.FEATHER, 11); g.bone(R.head, R.neck[2], 0.3);
        g.pen.c = [0, 1, 0.15 * Math.abs(u), 1]; g.pen.e = [1, rnd(), 0, 0.6];
        g.feather(mad(p, n, -0.01), norm(add([0, -0.55, -1], mul(n, 0.25))), n, { len: (0.3 - Math.abs(u) * 0.08) * rnd.range(0.9, 1.1), wid: 0.04, segs: 4, shape: hackle, bend: 0.12, cup: 0.2, normal: (pp, nn) => norm(mix3(nn, n, 0.6)) });
      }
    }

    // ---- shingled feathers over the breast, flowing back into the coat
    if (lod < 2) {
      const bf = B.field;
      const rows = lod ? 7 : 16;
      for (let j = 0; j < rows; j++) {
        const u = j / (rows - 1);
        const L = lerp(0.17, 0.24, u) * (lod ? 1.4 : 1), W = L * 0.34;
        const n = lod ? 9 : 24;
        for (let i = 0; i < n; i++) {
          const s = ((i + (j % 2) * 0.5 + rnd.sym(0.2)) / n) * 2 - 1;
          if (rnd() < smooth(0.55, 1, u) * 0.65) continue;
          // sweep from the front of the breast round the flanks and back along the belly
          const az = s * lerp(1.5, 2.4, u), el = lerp(0.75, -1.25, u) + Math.abs(s) * 0.5 * u;
          const c = [0, y + 0.02, lerp(0.55, 0.15, smooth(0.2, 1, u))];
          const dir = norm([Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)]);
          const d = exitOut(bf, c, dir, 0.9);
          if (d <= 0 || d > 0.85) continue;
          const p = mad(c, dir, d);
          if (Math.abs(p[0]) > 0.16 && p[1] > y - 0.12 && p[2] < 0.72) continue; // under the folded wing
          if (p[1] < y - 0.42) continue;
          const e = 0.02, nn = norm([bf(p[0] + e, p[1], p[2]) - bf(p[0] - e, p[1], p[2]), bf(p[0], p[1] + e, p[2]) - bf(p[0], p[1] - e, p[2]), bf(p[0], p[1], p[2] + e) - bf(p[0], p[1], p[2] - e)]);
          const flow = ortho(norm([p[0] * 0.5, -1 + u * 0.8, -0.3 - u]), nn);
          const late = u > 0.6;
          g.kind(K.FEATHER, late ? 11 : 9); chainSkin(g.pen, p[2], R.spineStops);
          g.pen.c = [smooth(0.1, -0.8, nn[1]) * 0.7, breastAcc(p), 0, 1]; g.pen.e = [1, rnd(), 0, 0.4]; g.pen.param = 0.3;
          const LL = L * rnd.range(0.85, 1.2);
          g.feather(mad(p, nn, -0.012), norm(mad(flow, nn, 0.07)), nn, { len: LL, wid: W, segs: lod ? 2 : 3, cols: lod ? 1 : 2, bend: 0.24, cup: 0.2, shape: late ? hackle : roundShape, normal: (pp, n2) => norm(mix3(n2, nn, 0.8)) });
        }
      }
    }

    // ---- beak: deep, narrow, with a keeled culmen and a sharp hook
    g.kind(K.KERATIN); g.bone(R.head);
    beak(g, (x, yy, z) => HP(x * 0.95, yy * 0.9, 0.15 + (z - 0.15) * 0.92), hs, lod);

    g.sym(() => {
      const ec = HP(0.088, 0.012, 0.1), er = 0.027 * hs, ef = norm([0.8, 0.0, 0.6]);
      // the lid line slants down toward the bill
      const slant = norm([0.25, 1, 0.4]);
      if (lod < 2) eye(g, R.head, ec, er, ef, { seg: sg(18, 8), sub: 2, up: slant });
      // supraorbital shelf: a wedge whose top runs back into the crown and whose edge overhangs the eye
      g.kind(K.PLUMAGE); g.bone(R.head);
      const edge = [HP(0.06, 0.02, 0.19), HP(0.094, 0.02, 0.152), HP(0.122, 0.026, 0.12), HP(0.132, 0.036, 0.086), HP(0.128, 0.048, 0.045), HP(0.108, 0.058, -0.01)];
      const inner = [HP(0.03, 0.075, 0.17), HP(0.04, 0.09, 0.14), HP(0.05, 0.1, 0.11), HP(0.055, 0.105, 0.08), HP(0.06, 0.105, 0.04), HP(0.07, 0.095, -0.02)];
      const under = [HP(0.04, 0.015, 0.17), HP(0.06, 0.02, 0.14), HP(0.075, 0.03, 0.115), HP(0.08, 0.036, 0.085), HP(0.085, 0.042, 0.05), HP(0.085, 0.048, 0.0)];
      const shelf = (u, v) => {
        // u: 0 underside root -> 0.3 lip -> 1 crown
        const E = spline(edge, v), I = spline(inner, v), U = spline(under, v);
        const taper = Math.sin(clamp(v, 0.02, 0.98) * PI) ** 0.35;
        const lip = mix3(mix3(I, U, 0.6), E, 0.6 + 0.4 * taper);
        if (u < 0.3) return mix3(U, lip, u / 0.3);
        const w = (u - 0.3) / 0.7;
        const p = mix3(lip, I, w);
        return add(p, mul([0.5, 0.85, 0], 0.02 * hs * Math.sin(w * PI) * taper));
      };
      g.patch(sg(8, 4), sg(14, 5), shelf, { inside: (u, v) => HP(0, 0.0, 0.08), uv: (u, v) => [u * 0.5, v * 1.0],
        attr: (pen, u, v) => { const lo = smooth(0.5, 0.25, u); pen.c = [0, 1, 0.15 + lo * 0.7, 0.4]; pen.e = [lerp(1, 0.4, lo), 0, 0, 0]; pen.param = 6; } });
      if (lod === 0) for (let i = 0; i < 9; i++) {
        const v = 0.12 + i * 0.085, p = shelf(0.45 + (i % 2) * 0.25, v);
        g.kind(K.FEATHER, 11); g.bone(R.head); g.pen.c = [0, 1, 0.3, 0.4]; g.pen.e = [1, rnd(), 0, 0.5];
        g.feather(p, norm([0.15, 0.18, -1]), norm([0.6, 1, 0.1]), { len: 0.1 + i * 0.008, wid: 0.024, segs: 3, shape: hackle, bend: 0.12 });
      }
      // dark orbital ring under the eye
      if (lod < 2) {
        g.kind(K.KERATIN); g.bone(R.head);
        const X = norm(cross([0, 1, 0], ef)), Y = cross(ef, X);
        const ring = []; for (let i = 0; i <= 12; i++) { const a = (i / 12) * TAU; ring.push(mad(mad(mad(ec, ef, er * 0.4), X, Math.cos(a) * er * 0.98), Y, Math.sin(a) * er * 0.95)); }
        g.tube(ring, er * 0.12, er * 0.12, { seg: 5, rings: 16, round: false, uv: (u, v) => [u, 0.5], attr: (pen) => { pen.c = [0.2, 0.8, 0, 0]; pen.e = [0.7, 0, 0, 0]; } });
      }

      // ---- powerful feathered foreleg
      g.kind(K.PLUMAGE);
      const prof = [[0.7, 0.1, 0.12], [1.0, 0.125, 0.15], [1.25, 0.135, 0.16, 0.01], [1.55, 0.118, 0.135], [1.8, 0.095, 0.105], [2.0, 0.08, 0.085], [2.3, 0.07, 0.074], [2.6, 0.064, 0.066], [2.72, 0.05, 0.05]];
      const leg = loftLeg(g, F, prof, { seg: sg(16, 6), rings: sg(24, 8), capStart: 0.08, capEnd: 0.05, uv: (u, v) => [u * 2, v * 2.6],
        shape: (th, t) => 1 + 0.08 * Math.cos(th * 2 + 1) * gauss(t, 0.3, 0.2),
        attr: (pen, u, th) => { pen.c = [smooth(0, -1, Math.cos(th)) * 0.6, 0, 0, 1]; pen.e = [lerp(0.75, 1, smooth(1, 1.6, u)), 0.3, 0, 0]; pen.param = 2.6; } });
      if (lod < 2) {
        const rows = lod ? 4 : 8;
        for (let j = 0; j < rows; j++) {
          const t = lerp(0.18, 0.86, j / (rows - 1)), n = lod ? 5 : 9;
          for (let i = 0; i < n; i++) {
            const th = ((i + (j % 2) * 0.5) / n) * TAU + rnd.sym(0.15);
            const back = Math.max(0, -Math.sin(th));
            const p = leg.point(t, th), nn = leg.normal(t, th), fr = leg.frame(t);
            const L = lerp(0.24, 0.13, t) * (1 + back * 0.5) * rnd.range(0.85, 1.15) * (lod ? 1.3 : 1);
            g.kind(K.FEATHER, t > 0.6 || back > 0.5 ? 11 : 10); legSkin(g.pen, F, p);
            g.pen.c = [smooth(0, -1, Math.cos(th)) * 0.6, 0, 0, 1]; g.pen.e = [1, rnd(), 0, 0.4];
            g.feather(mad(p, nn, -0.012), norm(mad(fr.T, nn, 0.07 + back * 0.1)), nn, { len: L, wid: L * 0.3, segs: lod ? 2 : 3, cols: lod ? 1 : 2, bend: 0.14, cup: 0.2, shape: t > 0.6 || back > 0.5 ? hackle : cardShape, normal: (pp, n2) => norm(mix3(n2, nn, 0.8)) });
          }
        }
      }
      // scaly shank and talons
      g.kind(K.KERATIN);
      loftLeg(g, F, [[2.4, 0.058, 0.062], [2.7, 0.056, 0.062], [2.9, 0.058, 0.062], [3.1, 0.068, 0.072], [3.5, 0.064, 0.064]], { seg: sg(12, 5), rings: sg(12, 5), capEnd: 0.1, uv: (u, v) => [u, v * 0.25],
        attr: (pen, u) => { pen.c = [1, 0.2, 0, 1]; pen.e = [lerp(0.6, 1, smooth(2.6, 3, u)), 0, 0, 0]; } });
      if (lod < 2) {
        const fr = { skel: { bind: { 0: [F.J[4][0], 0.055, F.J[4][2] - 0.05] } }, toes: 0 };
        const v0 = g.n;
        buildToes(g, fr, lod, { len: 0.25, r: 0.044, bare: true, alt: 1, dark: 0.2, claw: 1.0, clawR: 1.25, seg: 8, rings: 8, s: 8 });
        for (let i = v0; i < g.n; i++) { g.B[i * 4] = F.b[3]; if (g.P[i * 3 + 1] < 0.01) g.P[i * 3 + 1] = 0.01 + (g.P[i * 3 + 1] - 0.01) * 0.1; }
      }
    }, R.skel.map);
    equineLegs(g, R, lod, { noFront: true, hoof: { alt: 0, dark: 0.6 }, attr: (pen, u) => { pen.c = [0, 0, smooth(1.8, 2.6, u) * 0.5, 1]; } });
    horseTail(g, R, D, lod, rnd, { len: 1.2, full: 1.1, n: 36 });
    g.sym(() => buildWing(g, WR, lod, rnd, sg, { shell, tpm: 9, thickK: 1.1 }), R.skel.map);
    return g;
  });
  return { rig: R, skel: R.skel, geos, radius: 4.5, extra: { fold: WR.fold } };
}

/** Eagle bill in head units. Built from an upper (culmen) and lower (tomium) profile. */
function beak(g, HP, hs, lod) {
  const nu = [14, 8, 5][lod], nv = [26, 12, 6][lod];
  // culmen runs forward then hooks down; tomium is the cutting edge beneath it
  const cul = [[0.075, 0.15], [0.082, 0.22], [0.074, 0.29], [0.045, 0.345], [-0.005, 0.378], [-0.065, 0.385], [-0.125, 0.368]];
  const tom = [[-0.045, 0.13], [-0.04, 0.2], [-0.036, 0.26], [-0.04, 0.305], [-0.06, 0.335], [-0.09, 0.352], [-0.125, 0.368]];
  const wid = curve([[0, 0.064], [0.2, 0.054], [0.45, 0.04], [0.65, 0.027], [0.85, 0.014], [1, 0.0015]]);
  const C3 = cul.map(([a, b]) => [0, a, b]), T3 = tom.map(([a, b]) => [0, a, b]);
  const upper = (u, v) => {
    const c = spline(C3, v), t = spline(T3, v);
    // u 0..1 goes from the left tomium over the culmen to the right tomium
    const s = u * 2 - 1, a = Math.abs(s);
    const w = wid(v);
    // ogive section: sharp ridge on top, full cheeks, tucked cutting edge
    const x = Math.sin(Math.min(1, a / 0.8) * PI * 0.5) * w * (a > 0.8 ? 1 - (a - 0.8) * 0.8 : 1);
    const h = Math.pow(a, 1.25);
    const cere = 1 + 0.06 * gauss(v, 0.12, 0.1);
    return HP(Math.sign(s) * x * cere, lerp(c[1], t[1], h), lerp(c[2], t[2], h));
  };
  const mid = (v) => { const c = spline(C3, v), t = spline(T3, v); return HP(0, (c[1] + t[1]) / 2, (c[2] + t[2]) / 2 - 0.01); };
  g.patch(nu, nv, upper, { inside: (u, v) => add(mid(Math.min(v, 0.6)), [0, -0.02, -0.05]), uv: (u, v) => [u, v],
    attr: (pen, u, v) => {
      const a = Math.abs(u * 2 - 1);
      const cere = 1 - smooth(0.2, 0.27, v - a * 0.08);
      const nostril = gauss(v, 0.17, 0.035) * gauss(a, 0.5, 0.12);
      pen.c = [cere, nostril * 0.9 + smooth(0.85, 1, a) * 0.35 * (1 - cere), 0.05 * (1 - cere), 0]; pen.e = [lerp(0.8, 1, smooth(0, 0.15, v)), 0, 0, 0.3];
    } });
  // palate closing the underside
  g.patch(2, nv >> 1, (u, v) => { const p = mix3(upper(0, v * 0.9), upper(1, v * 0.9), u); return [p[0], p[1] + 0.01 * hs * (1 - Math.abs(u * 2 - 1)), p[2]]; }, { inside: (u, v) => add(mid(v), [0, 0.2, 0]), uv: (u, v) => [u, v], attr: (pen) => { pen.c = [0, 0.8, 0, 0]; pen.e = [0.4, 0, 0, 0]; } });
  // lower mandible
  const low = [[-0.085, 0.13], [-0.08, 0.2], [-0.07, 0.26], [-0.058, 0.305], [-0.05, 0.325]].map(([a, b]) => [0, a, b]);
  const lw = curve([[0, 0.05], [0.4, 0.036], [0.8, 0.02], [1, 0.004]]);
  const lower = (u, v) => {
    const t = spline(T3, v * 0.56), b = spline(low, v), s = u * 2 - 1, a = Math.abs(s);
    const h = 1 - Math.cos(a * PI / 2);
    return HP(Math.sin(s * PI / 2) * lw(v), lerp(b[1], t[1] + 0.008, h), lerp(b[2], t[2], h));
  };
  g.patch(nu >> 1, nv >> 1, lower, { inside: (u, v) => { const t = spline(T3, v * 0.56); return HP(0, t[1] + 0.02, t[2]); }, uv: (u, v) => [u, 0.3 + v * 0.5],
    attr: (pen, u, v) => { pen.c = [(1 - smooth(0.1, 0.35, v)) * 0.9, 0.2, 0.1, 0]; pen.e = [0.8, 0, 0, 0.4]; } });
}

const COATS = [
  { n: 'grey', d: '#66696e', v: '#a8aaab', a: '#a4a6a8', k: '#2a2b2e', h: '#3a3b3e', cere: '#b8943c' },
  { n: 'bronze', d: '#6e4f30', v: '#b09a78', a: '#b08a50', k: '#33241a', h: '#4a3422', cere: '#b8943c' },
  { n: 'chestnut', d: '#643420', v: '#a88068', a: '#a06a40', k: '#2a160e', h: '#5a2c18', cere: '#b8943c' },
  { n: 'black', d: '#26252a', v: '#3e3d42', a: '#45444c', k: '#101012', h: '#18181a', cere: '#b8943c' },
  { n: 'roan', d: '#80625a', v: '#b8a49a', a: '#b09888', k: '#3e2c28', h: '#5a403a', cere: '#b8943c' },
];
export function hippogriffLook(R, i) {
  const c = COATS[(i ?? ((R() * COATS.length) | 0)) % COATS.length];
  return { dorsal: jitterCol(c.d, R, 0.08), ventral: c.v, accent: c.a, dark: c.k, pale: jitterCol(c.v, R, 0.05), darkAmt: 0.5, paleAmt: 0.08, scale: 4, pattern: 0.7,
    p0: [0.7, 0.3, 0.4, 0], p1: [3, 0.9, 0.5, 0.6], p2: [0.8, 0.2, 7, 0.35], p3: [0.15, 0.7, 0, 0], g2: [0.12, 0.16, 2.2, -0.3], g3: [0.5, 0.25, 0.35, 0],
    x1: c.h, x2: c.k, x3: c.v, x3w: 0.32, x4: c.cere, keratin: '#55585e', tip: 0.75, iris: '#ff9410', pupil: 0.4, rough: 0.7, sheen: 0.5, trans: 0.25,
    d0: [0, 0, 0.03, 0], d1: [0.01, 0.9, 1.2, R() * 9], seed: R() * 9 };
}
