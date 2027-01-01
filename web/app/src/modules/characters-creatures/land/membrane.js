// Bat-like membrane wing: arm, elongated fingers, scalloped skin. Left wing built spread along +X.
import { K, chainSkin } from '../core/geo.js';
import { qAxis, qMul, qRot, qAlign, qSlerp, qEuler } from '../core/rig.js';
import { add, sub, mul, mad, norm, mix3, len, dist, lerp, smooth, sat, clamp, PI } from '../core/util.js';
import { mq, mp } from '../birds/birdPose.js';

/**
 * o: { parent, at (shoulder), span, chord, attach (point on the flank where the trailing edge ends), fingers, thick, fold: {...} }
 */
export function layoutMembrane(R, o) {
  const sk = R.skel, s = o.span, c = o.chord || s * 0.45, A = o.at;
  const W = (R.mw = { o, s, c, parent: o.parent });
  W.S = A; W.E = add(A, [s * 0.2, s * 0.03, -s * 0.1]); W.Wr = add(A, [s * 0.46, s * 0.05, s * 0.06]);
  const nf = o.fingers || 4;
  // finger tips fan from forward-out to back
  const fan = o.fan || [[0.56, -0.02], [0.47, -0.27], [0.3, -0.42], [0.08, -0.44]];
  W.arm0 = sk.pair('mw0', o.parent, W.S); W.arm1 = sk.pair('mw1', W.arm0, W.E);
  W.fingers = [];
  for (let i = 0; i < nf; i++) {
    const f = fan[i], tip = add(W.Wr, [f[0] * s, -s * 0.04 * (1 + i * 0.3), f[1] * s * (c / (s * 0.45))]);
    const mid = add(mix3(W.Wr, tip, 0.5), [0, s * 0.025, s * 0.02 * (1 - i / nf)]);
    const b0 = sk.pair('mf' + i, W.arm1, W.Wr), b1 = sk.pair('mg' + i, b0, mid);
    W.fingers.push({ tip, mid, b0, b1, d0: norm(sub(mid, W.Wr)), d1: norm(sub(tip, mid)), l0: dist(W.Wr, mid), l1: dist(mid, tip) });
  }
  W.attach = o.attach; W.attachB = o.attachBone ?? o.parent;
  return W;
}

export function buildMembrane(g, R, lod, o = {}) {
  const W = R.mw, s = W.s, th = (W.o.thick || 0.018) * s, kind = o.kind ?? K.SKIN;
  const seg = [8, 5, 4][lod] || 4;
  const bone = (pts, r0, r1, stops) => {
    g.kind(kind);
    g.tube(pts, (t) => lerp(r0, r1, t) * (1 + 0.25 * Math.exp(-(((t - 0.5) / 0.06) ** 2)) * (pts.length === 3 ? 1 : 0)), 0, { seg, rings: lod ? 4 : 10, attr: (pen, t) => { chainSkin(pen, t, stops); pen.c = [0, 0, o.dark ?? 0.3, 0.5]; pen.e = [1, 0, 0, 0]; } });
  };
  g.sym(() => {
    bone([mad(W.S, [-1, 0, 0], s * 0.04), W.S, W.E], th * 1.5, th, [[0.1, W.parent], [0.3, W.arm0]]);
    bone([W.E, mix3(W.E, W.Wr, 0.5), W.Wr], th, th * 0.75, [[0, W.arm0], [0.15, W.arm1]]);
    g.kind(kind); g.bone(W.arm1); g.pen.c = [0, 0, 0.3, 0.5];
    if (lod < 2) g.blob(W.Wr, th * 1.15, { seg: 8, rings: 6 });
    for (const f of W.fingers) bone([W.Wr, f.mid, f.tip], th * 0.6, th * 0.12, [[0.4, f.b0], [0.6, f.b1]]);
    if (lod < 2) { // thumb claw
      g.kind(K.KERATIN); g.bone(W.arm1); g.pen.c = [0, 0.3, 0, 0];
      g.tube([W.Wr, add(W.Wr, [s * 0.01, s * 0.01, s * 0.05]), add(W.Wr, [s * 0.03, -s * 0.01, s * 0.08])], th * 0.6, th * 0.05, { seg: 5, rings: 5 });
    }
    // skin panels
    g.kind(K.MEMBRANE); g.pen.cls = 2;
    const nu = [8, 4, 2][lod] || 2, nv = [10, 5, 3][lod] || 3;
    const along = (f, v) => (v < 0.5 ? mix3(W.Wr, f.mid, v * 2) : mix3(f.mid, f.tip, v * 2 - 1));
    const fb = (f, v) => (v < 0.5 ? [f.b0, f.b1, smooth(0.35, 0.5, v) * 0.5] : [f.b1, f.b0, (1 - smooth(0.5, 0.65, v)) * 0.5]);
    const setW = (pen, list) => { const m = new Map(); for (const [b, w] of list) if (w > 0.001) m.set(b, (m.get(b) || 0) + w); const e = [...m].sort((a, b) => b[1] - a[1]).slice(0, 4); const t = e.reduce((a, b) => a + b[1], 0); pen.bones = [0, 1, 2, 3].map((i) => e[i]?.[0] || 0); pen.w = [0, 1, 2, 3].map((i) => (e[i] ? e[i][1] / t : 0)); };
    const fw = (f, v, k) => { const [a, b, w] = fb(f, v); return [[a, k * (1 - w)], [b, k * w]]; };
    const uvs = 1 / s;
    for (let i = 0; i < W.fingers.length - 1; i++) {
      const A = W.fingers[i], B = W.fingers[i + 1];
      g.patch(nu, nv, (u, v) => {
        const sc = 1 - (o.scallop ?? 0.22) * Math.sin(u * PI) ** 0.8;
        const vv = 0.02 + v * 0.98 * sc;
        const p = mix3(along(A, vv), along(B, vv), u);
        p[1] += Math.sin(u * PI) * Math.sin(v * PI * 0.9) * s * 0.025;
        return p;
      }, { inside: (u, v) => add(mix3(along(A, v), along(B, v), u), [0, -1, 0]), uv: (u, v, p) => [p[0] * uvs * 2, p[2] * uvs * 2],
        attr: (pen, u, v) => { const vv = v * (1 - 0.22 * Math.sin(u * PI)); setW(pen, [...fw(A, vv, 1 - u), ...fw(B, vv, u)]); const edge = Math.min(u, 1 - u); pen.c = [1, 0.5 * Math.sin(u * PI), (1 - smooth(0, 0.15, edge)) * 0.6, 0]; pen.e = [1, 0, 0, 0]; } });
    }
    // inner panel: last finger -> flank
    const F = W.fingers[W.fingers.length - 1];
    const lead = (u) => (u < 0.55 ? mix3(W.Wr, W.E, u / 0.55) : mix3(W.E, W.S, (u - 0.55) / 0.45));
    g.patch(nu + 4, nv, (u, v) => {
      const a = along(F, v), top = lead(u);
      const trail = mix3(F.tip, W.attach, u); trail[2] += Math.sin(u * PI) * s * 0.1;
      const p = u === 0 ? a : mix3(top, trail, v);
      const q = mix3(a, p, smooth(0, 0.25, u));
      q[1] += Math.sin(u * PI) * Math.sin(v * PI) * s * 0.03;
      return q;
    }, { inside: (u, v) => add(mix3(lead(u), mix3(F.tip, W.attach, u), v), [0, -1, 0]), uv: (u, v, p) => [p[0] * uvs * 2, p[2] * uvs * 2],
      attr: (pen, u, v) => {
        const kf = 1 - smooth(0, 0.6, u), kb = smooth(0.5, 1, u) * smooth(0.1, 0.8, v), ka = Math.max(0, 1 - kf - kb);
        const k1 = 1 - smooth(0.4, 0.7, u), kr = smooth(0.85, 1, u) * (1 - v);
        setW(pen, [...fw(F, v, kf), [W.attachB, kb], [W.arm1, ka * k1], [W.arm0, ka * (1 - k1) * (1 - kr)], [W.parent, ka * kr]]);
        pen.c = [1, 0.4 * Math.sin(u * PI), 0.3 * (1 - smooth(0, 0.1, v)), 0]; pen.e = [1, 0, 0, 0];
      } });
    // propatagium
    if (lod < 2) g.patch(6, 3, (u, v) => mix3(mix3(W.S, W.Wr, u), lead(1 - u), v), { inside: add(W.E, [0, -1, 0]), uv: (u, v, p) => [p[0] * uvs * 2, p[2] * uvs * 2],
      attr: (pen, u) => { setW(pen, [[W.arm0, 1 - u], [W.arm1, u]]); pen.c = [1, 0, 0.3, 0]; } });
  }, R.skel.map);
}

/** st: { fold, flap, wphase, sweep, flare, bank } */
export function poseMembrane(P, R, st) {
  const W = R.mw, o = W.o, fold = st.fold ?? 0, A = (st.flap || 0) * (1 - fold), ph = st.wphase || 0;
  const cyc = Math.cos(ph), vel = -Math.sin(ph), up = Math.max(0, vel) * A, dn = Math.max(0, -vel) * A;
  const pq = P.getQ(W.parent);
  const F = o.fold || {};
  for (let s = 0; s < 2; s++) {
    const M = s ? mp : (v) => v, MQ = s ? mq : (q) => q;
    const base = MQ(pq), sh = M(P.xf(W.parent, M(W.S)));
    const bank = (s ? -1 : 1) * (st.bank || 0), fl = st.flare || 0, sw = st.sweep || 0;
    const elev = 0.1 + (o.dihedral || 0) + A * (0.1 + 0.7 * cyc) + fl * 0.35 + bank * 0.1;
    const q0 = qMul(base, qMul(qAxis(0, 1, 0, -0.2 * dn + 0.5 * up + 0.6 * sw - 0.4 * fl), qMul(qAxis(0, 0, 1, elev), qAxis(1, 0, 0, 0.15 * dn - 0.3 * fl))));
    const q1 = qMul(q0, qMul(qAxis(0, 1, 0, -0.7 * up - 0.9 * sw), qAxis(0, 0, 1, -0.35 * vel * A)));
    // folded frames: elbow back and up, wrist forward/up beside the shoulder, fingers trailing down the flank
    const fd0 = norm(F.d0 || [0.25, 0.5, -0.8]), fd1 = norm(F.d1 || [0.05, 0.75, 0.65]), fd2 = F.d2 || [0.02, -0.45, -0.9];
    const e = smooth(0, 1, fold);
    const Q0 = qSlerp(q0, qMul(base, qAlign(norm(sub(W.E, W.S)), [0, 1, 0], fd0, [1, 0, 0])), e);
    const Q1 = qSlerp(q1, qMul(base, qAlign(norm(sub(W.Wr, W.E)), [0, 1, 0], fd1, [1, 0, 0])), e);
    const E = add(sh, qRot(Q0, sub(W.E, W.S))), Wr = add(E, qRot(Q1, sub(W.Wr, W.E)));
    P.place(W.arm0 + s, M(sh), MQ(Q0)); P.place(W.arm1 + s, M(E), MQ(Q1));
    const n = W.fingers.length;
    W.fingers.forEach((f, i) => {
      const t = i / (n - 1);
      const close = (0.5 * up + 0.9 * sw) * (1 - t * 0.8) + 0.15 * up;
      let qa = qMul(Q1, qMul(qAxis(0, 1, 0, close * (1 - e)), qAxis(0, 0, 1, (-0.3 * vel * A + 0.1 * dn) * (1 - t))));
      if (e > 0) { const d = norm([fd2[0] + 0.03 * (1 - t) + (F.spread ?? 0.05) * i * 0.3, fd2[1] - t * (F.fan ?? 0.35), fd2[2]]); qa = qSlerp(qa, qMul(base, qAlign(f.d0, [0, 1, 0], d, [1, 0.2, 0])), e); }
      const mid = add(Wr, qRot(qa, sub(f.mid, W.Wr)));
      const qb = qMul(qa, qMul(qAxis(0, 0, 1, (-0.35 * vel * A - 0.08) * (1 - e)), qAxis(0, 1, 0, 0.2 * up * (1 - e))));
      P.place(f.b0 + s, M(Wr), MQ(qa)); P.place(f.b1 + s, M(mid), MQ(qb));
    });
  }
}
