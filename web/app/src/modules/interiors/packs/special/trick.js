// Vanishing trick steps: a few treads halfway up give way under the player, hold them for a moment, then return.
// The nav edge is never touched, so NPCs keep using the stair.
import { clamp, m4, lerp } from '../../lib.js';
import { helixY } from '../../layout/stairs.js';
import { helixSteps, helixTread, treadTop, trickAt } from '../../fabric/stairmesh.js';
import { helixT, helixScan, hPt, hAng, polar, makeCarrier, ease } from './util.js';

const DROP = 0.62, HOLD = 1.5, RISE = 0.7, COOL = 2.5;

export function setupTricks(K) {
  const out = (K.tricks = []);
  for (const core of K.L.cores) {
    if (core.type !== 'helix' || !core.enclosed) continue;
    for (const h of core.flights) if (trickAt(core, h) !== null && h.surf) out.push(makeTrick(K, core, h));
  }
  return out;
}

function makeTrick(K, core, h) {
  const st = h.flight?.stair || core.flight.stair, S = helixSteps(h), wood = core.style === 'wooden';
  const rm = (h.r0 + h.r1) / 2, arc = S.sw * rm; // metres per unit t
  const count = clamp(Math.round(0.95 / (S.dt * arc)), 2, 4);
  const i0 = Math.floor(S.n / 2) - (count > 2 ? 1 : 0), i1 = i0 + count;
  const t0 = h.f0 + i0 * S.dt, t1 = h.f0 + i1 * S.dt, tm = (t0 + t1) / 2;
  const yLo = helixY(h, t0), yHi = helixY(h, t1), yMid = helixY(h, tm);
  const floor = yMid - DROP;
  h.gaps = [{ i0, i1, depth: DROP, floor }];
  // collision gap reaches a little past the visible one so that rim support cannot bridge it
  const pad = 0.12 / arc;
  const pos = hPt(h, tm, rm);
  const T = { id: st.key || st.id, st, core, h, i0, i1, t0, t1, pos, floor, state: 'armed', t: 0, k: 0, lift: 0, count: 0, wood, armed: true };
  const inGap = (t) => t > t0 - pad && t < t1 + pad;
  const orig = h.surf.fn;
  h.surf.fn = (x, z, maxY) => (T.state === 'armed' || T.state === 'cool' || K.testing ? orig(x, z, maxY) : helixScan(h, x, z, maxY, (t, y) => (inGap(t) ? -Infinity : y)));

  const gapT = (x, z) => { const t = helixT(h, x, z, yMid); return t !== null && inGap(t) ? t : null; };
  const car = makeCarrier(K.W, pos, 3, (x, z) => {
    const t = gapT(x, z); if (t === null) return -Infinity;
    const top = helixY(h, t) + 0.004;
    return T.state === 'rise' ? lerp(Math.min(floor, top), top, ease(T.lift)) : Math.min(floor, top);
  }, { tag: 'int:trick:' + T.id, enabled: false, surface: wood ? 'wood' : 'stone' });
  // car centre only needs to travel vertically; its radius must cover the annulus
  car.c.radius = core.R + 1.5; (K.C.world || K.C)._bounds(car.c);

  // invisible kerbs that keep the caught foot in the hole
  const kerb = (t, s) => {
    const a = hAng(h, t), d = Math.sign(h.sweep) * s, p = polar(h.c, a, rm, floor);
    const c = K.blocker([p[0] - Math.sin(a) * d * 0.1, floor - 0.2, p[2] + Math.cos(a) * d * 0.1], [-Math.sin(a), Math.cos(a)], h.r1 - h.r0 + 0.6, yHi - floor + 2.2, 'trick', 0.08);
    c.enabled = false; return c;
  };
  // keep the body centre at least ~0.22 m inside the collision gap (kerb face + body radius = 0.28 m)
  const inset = (0.22 - 0.28) / arc;
  const kerbs = [kerb(t0 - pad + inset, -1), kerb(t1 + pad - inset, 1)];
  const hold = (on) => { for (const c of kerbs) c.enabled = on; };

  let view = null, motes = [], glow = null, told = 0;
  const draw = () => {
    if (!view) return;
    for (let i = 0; i < count; i++) {
      const k = clamp(T.k * 1.4 - (i / count) * 0.4, 0, 1), e = ease(k);
      const a = hAng(h, h.f0 + (i0 + i + 0.5) * S.dt), c = polar(h.c, a, rm, treadTop(h, i0 + i, S));
      if (wood) view.at([c[0], c[1] - e * 0.9, c[2]], [e * 0.5 * (i % 2 ? 1 : -1), -a, e * 0.7], Math.max(0.001, 1 - e * e), i);
      else view.at([c[0] - Math.cos(a) * e * 0.5, c[1] - e * 0.35, c[2]], -a, [Math.max(0.001, 1 - e), Math.max(0.001, 1 - e * 0.8), Math.max(0.001, 1 - e * 0.5)], i);
    }
    view.show(T.k < 0.999);
    const fx = T.state === 'armed' || T.state === 'cool' ? 0 : Math.sin(clamp(T.k, 0, 1) * Math.PI) * 0.9 + 0.25;
    motes.forEach((s, i) => s.set(fx * (0.6 + 0.4 * Math.sin(K.time * 5 + i))));
    if (glow) glow.on = T.state === 'armed' || T.state === 'cool' ? 0 : 0.4 + fx;
  };

  T.trigger = (quiet) => {
    if (T.state !== 'armed' && T.state !== 'cool') return false;
    T.state = 'fall'; T.t = 0; T.lift = 0; T.count++; T.armed = false;
    car.jump(floor, 0); car.on = true; hold(true);
    if (!quiet) {
      K.sound(wood ? 'creak' : 'whoosh', pos, 0.8); K.sound(wood ? 'impact' : 'magic_cast', pos, 0.5);
      K.burst(wood ? 'dust' : 'sparkle', [pos[0], pos[1] + 0.2, pos[2]], wood ? undefined : [1, 0.8, 0.5]);
      if (told++ < 2) K.toast(wood ? '朽坏的台阶塌了！' : '脚下的台阶消失了！', wood ? 'The rotten treads gave way!' : 'A trick step! Jump it next time');
    }
    return true;
  };
  T.reset = () => { T.state = 'armed'; T.t = 0; T.k = 0; T.lift = 0; T.armed = true; car.on = false; hold(false); draw(); };
  /** Freeze in the vanished pose (for captures). */
  T.pose = (k) => { T.k = k; T.state = k > 0 ? 'hold' : 'armed'; T.frozen = k > 0; draw(); };

  const where = (p) => {
    if (!p) return null;
    const q = p.position; if (Math.abs(q[1] - yMid) > 2 || Math.abs(q[0] - h.c[0]) > core.R + 0.5 || Math.abs(q[2] - h.c[1]) > core.R + 0.5) return null;
    return helixT(h, q[0], q[2], q[1]);
  };

  K.ticks.push((dt) => {
    if (T.frozen) return;
    T.t += dt;
    const p = K.player(), t = where(p);
    switch (T.state) {
      case 'armed':
        if (t !== null && t > t0 + 0.05 / arc && t < t1 - 0.05 / arc && p.onGround !== false && Math.abs(p.position[1] - helixY(h, t)) < 0.3) T.trigger();
        return;
      case 'fall':
        T.k = Math.min(1, T.k + dt / 0.22);
        if (T.k >= 1) { T.state = 'hold'; T.t = 0; }
        break;
      case 'hold':
        if (T.t > HOLD || (t === null && T.t > 0.6)) { T.state = 'rise'; T.t = 0; K.sound(wood ? 'creak' : 'repair', pos, 0.4); }
        break;
      case 'rise': {
        T.lift = Math.min(1, T.lift + dt / RISE); T.k = 1 - T.lift;
        car.move(floor + ease(T.lift) * DROP, 0);
        if (T.lift > 0.9) hold(false);
        if (T.lift >= 1) { T.state = 'cool'; T.t = 0; T.k = 0; car.on = false; }
        break;
      }
      case 'cool':
        if ((t === null || t < t0 - 0.5 / arc || t > t1 + 0.5 / arc) && T.t > COOL) { T.state = 'armed'; T.armed = true; }
        return;
    }
    draw();
  });
  K.settles.push(() => { if (!T.frozen && T.state !== 'armed') T.reset(); });
  K.tests.push((on) => { if (on) { T.frozen = false; T.reset(); } });

  K.inits.push(() => {
    const cell = K.coreCell(core); if (!cell) return;
    const look = core.look || {};
    // one tread modelled about its own centre, radial axis along +X
    const i = i0 + (count >> 1), a = hAng(h, h.f0 + (i + 0.5) * S.dt), c = polar(h.c, a, rm, treadTop(h, i, S));
    view = K.mesh((g) => {
      g.push(m4.multiply(m4.compose([0, 0, 0], a), m4.compose([-c[0], -c[1], -c[2]])));
      g.m(look.tread || (wood ? 'oak' : 'trim')).c(0.93);
      helixTread(g, h, i, S, wood, { ext: 0.15, closed: true, riser: wood && !look.openTreads, side: true, th: wood ? 0.06 : S.rise + 0.12 });
      // a hairline tell for the observant
      g.m(wood ? 'black' : 'stone_dark').c(0.5);
      const P = (da, r) => polar(h.c, a + da, r, c[1] + 0.004);
      g.face(P(-0.05, rm - 0.3), P(0.02, rm - 0.05), P(0.03, rm - 0.05), P(-0.04, rm - 0.3), [0, 1, 0]);
      g.face(P(0.02, rm - 0.05), P(-0.03, rm + 0.25), P(-0.02, rm + 0.25), P(0.03, rm - 0.05), [0, 1, 0]);
      g.pop();
    }, cell, { name: 'trick', count });
    const col = wood ? [0.8, 0.65, 0.5] : [1, 0.8, 0.5];
    motes = [0, 1, 2].map((j) => K.sprite(wood ? 'smoke' : 'sparkle', cell, hPt(h, lerp(t0, t1, (j + 0.5) / 3), rm + (j - 1) * 0.25, -0.2), wood ? 0.5 : 0.45, wood ? 0.8 : 0.7, { color: col, i: wood ? 0.5 : 1.2 }));
    glow = K.light(cell, [pos[0], yMid + 0.6, pos[2]], { color: col, i: 3, r: 4, on: 0 });
    draw();
  });
  return T;
}
