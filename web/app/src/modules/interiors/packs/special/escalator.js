// Rising spiral stairs: the treads travel steadily upward and carry whoever stands on them.
import { clamp, lerp, curve } from '../../lib.js';
import { helixY } from '../../layout/stairs.js';
import { helixSteps } from '../../fabric/stairmesh.js';
import { helixT, hAng, hPt, makeCarrier } from './util.js';

export function setupEscalators(K) {
  const list = (K.W.escalators = []);
  for (const core of K.L.cores) if (core.type === 'helix') for (const h of core.flights) if (h.flight?.escalator && h.surf) list.push(makeEscalator(K, core, h));
  if (!list.length) K.W.escalators = null;
  return list;
}

function makeEscalator(K, core, h) {
  const f = h.flight, st = f.stair, S = helixSteps(h), dir = Math.sign(h.sweep);
  const rm = h.r0 + (h.r1 - h.r0) * 0.55, arc = S.sw * rm;
  const E = { id: st.key || st.id, stair: st.id, core, h, speed: 1.25, rate: 1, phase: 0, on: true, riding: false, position: hPt(h, 0.5, rm) };
  // the belt runs a little onto both landings so that riders are picked up and set down
  const ta = Math.max(0, h.f0 - 0.5 / arc), tb = Math.min(1 - 0.1 / arc, 1 - h.f1 + 0.45 / arc);
  let ref = h.y0;
  const car = makeCarrier(K.W, [h.c[0], h.y0, h.c[1]], h.r1 + 0.2, (x, z) => {
    const t = helixT(h, x, z, ref);
    return t !== null && t >= ta && t <= tb ? helixY(h, t) + 0.006 : -Infinity;
  }, { tag: 'int:escalator:' + st.id, enabled: false });

  E.carry = (body, dt) => { // used by headless tests and the live tick alike
    const q = body?.position;
    let t = null;
    if (q && E.on && !K.testing && q[1] > h.y0 - 0.5 && q[1] < h.y1 + 1 && Math.hypot(q[0] - h.c[0], q[2] - h.c[1]) < h.r1 + 0.1) {
      t = helixT(h, q[0], q[2], q[1]);
      if (t !== null && (t < ta || t > tb || Math.abs(helixY(h, t) - q[1]) > 1.2)) t = null;
    }
    E.riding = t !== null;
    car.on = E.riding;
    let want = E.on ? 1 : 0;
    if (t !== null) {
      ref = q[1];
      // yield to someone deliberately walking down: this is the only way back
      const a = hAng(h, t), v = body.velocity || [0, 0, 0], along = (-Math.sin(a) * v[0] + Math.cos(a) * v[2]) * dir;
      if (along < -0.8) want = 0.15;
    }
    E.rate += clamp(want - E.rate, -dt * 2.5, dt * 1.5);
    const dT = ((E.speed * E.rate) / arc) * dt;
    E.phase = (E.phase + dT / S.dt) % S.n;
    if (t !== null && dT > 0) {
      const t2 = Math.min(1, t + dT);
      car.push(helixY(h, t2) - helixY(h, t), -(h.sweep * (t2 - t)));
    }
  };
  E.set = (on) => { E.on = !!on; st.gateState = on ? 'rising' : 'stopped'; return E.on; };
  E.set(true);

  let view = null;
  const N = S.n + 1;
  const draw = () => {
    if (!view?.shown) return;
    const fr = E.phase % 1;
    for (let i = 0; i < N; i++) {
      const u = i + fr - 0.5; // tread index, continuous
      const t = h.f0 + (u + 0.5) * S.dt, a = hAng(h, t);
      // emerge from under the lower landing and sink into the upper one
      let y = h.y0 + (u + 0.6) * S.rise;
      if (u < 0.5) y = lerp(h.y0 - 0.08, h.y0 + 1.1 * S.rise, clamp((u + 0.5) / 1, 0, 1));
      if (u > S.n - 1.5) y = lerp(Math.min(y, h.y1 - 0.012), h.y1 - 0.1, clamp(u - (S.n - 0.5), 0, 1));
      view.at([h.c[0], y, h.c[1]], -a, 1, i);
    }
  };
  K.ticks.push((dt) => {
    const p = K.player();
    if (!p && !E.riding && view && !view.shown) return;
    E.carry(p, dt); draw();
  });
  K.tests.push((on) => { if (on) car.on = false; });

  // fixed stringer hiding the edges of the moving treads
  const look = () => core.look || {};
  K.dressCore(core, (g, c, range) => {
    if (range && !(h.y0 >= range[0] - 0.01 && h.y0 < range[1] - 0.01)) return;
    const n = Math.ceil(S.sw / 0.12), path = (r, dy) => curve(n, (u) => hPt(h, lerp(h.f0, 1 - h.f1, u), r, dy));
    g.m(look().tread || 'trim');
    // profile with +s outward; sweep side = cross(t, up) points inward for increasing angle
    const prof = [[-0.04, -0.5], [0.04, -0.5], [0.08, -0.44], [0.08, -0.36], [0.05, -0.33], [0.05, -0.12], [0.09, -0.08], [0.09, 0.06], [0.05, 0.1], [-0.12, 0.1], [-0.12, -0.5]].map(([s, y]) => [s * -dir, y]);
    g.sweep(path(h.r1 + 0.02, 0), prof, { closed: true, caps: true, up: [0, 1, 0], crease: 40 });
    g.m('brass').c(0.8); g.tube(path(h.r1 + 0.085, -0.22), 0.022, { seg: 5 }); g.c(1);
    // comb plates at both ends
    for (const [t, y, s] of [[h.f0, h.y0, -1], [1 - h.f1, h.y1, 1]]) {
      const a = hAng(h, t);
      g.in(h.c[0], y, h.c[1], -a, () => { g.m('brass').c(0.75); const z0 = -s * dir * 0.02, z1 = s * dir * 0.16; g.bx(h.r0, -0.02, Math.min(z0, z1), h.r1, 0.012, Math.max(z0, z1), 'y'); g.c(1); });
    }
  });

  K.inits.push(() => {
    const A = K.cellOf(f.A), B = K.cellOf(f.B), cell = A || B; if (!cell) return;
    const half = (S.dt * S.sw) / 2, r0 = h.r0 - 0.05, r1 = h.r1 - 0.08, th = S.rise + 0.2;
    view = K.mesh((g) => {
      const P = (a, r, y) => [Math.cos(a) * r, y, Math.sin(a) * r];
      const a0 = -half * dir, a1 = half * dir, nose = (0.03 / rm) * dir;
      g.m(look().tread || 'trim');
      const segs = 3;
      for (let i = 0; i < segs; i++) {
        const p = lerp(a0 + nose, a1, i / segs), q = lerp(a0 + nose, a1, (i + 1) / segs);
        g.face(P(p, r0, 0), P(p, r1, 0), P(q, r1, 0), P(q, r0, 0), [0, 1, 0]);
      }
      const back = [Math.sin(a0) * dir, 0, -Math.cos(a0) * dir];
      g.wear(0.5); g.face(P(a0, r0, -0.03), P(a0, r1, -0.03), P(a0 + nose, r1, 0), P(a0 + nose, r0, 0), [back[0] * 0.7, 0.7, back[2] * 0.7]); g.wear(0);
      const k = g.vcount; g.face(P(a0, r0, -th), P(a0, r1, -th), P(a0, r1, -0.03), P(a0, r0, -0.03), back); g.vao(k, 0.5); g.vao(k + 1, 0.5);
      // brass inlay across each tread makes the travel legible
      g.m('brass').c(0.7);
      const b0 = a0 + nose + (0.04 / rm) * dir, b1 = b0 + (0.025 / rm) * dir;
      g.face(P(b0, r0 + 0.25, 0.003), P(b0, r1 - 0.2, 0.003), P(b1, r1 - 0.2, 0.003), P(b1, r0 + 0.25, 0.003), [0, 1, 0]);
    }, cell, { name: 'escalator', count: N, cells: [A, B].filter(Boolean), pad: 2 });
    K.W.R.hooks.show.push((c) => { if (c === A || c === B) { view.sync(); draw(); } });
  });
  return E;
}
