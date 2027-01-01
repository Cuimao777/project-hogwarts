// Teaches the crowd simulation's local Great Hall router about the dais:
// walk around it to reach the back door, and climb the steps and pass the ends of the high table to reach staff seats.
import { DAIS, HIGH, BACKWALL } from './hall_layout.js';

export function daisRouter(base, cx, y0, cz) {
  const D = DAIS, foot = D.z0 - D.steps * D.tread, side = D.x + 1.35, back = (D.z1 + BACKWALL) / 2;
  const end = (HIGH.hw + D.x) / 2, front = HIGH.z - HIGH.d / 2 - 0.8, rear = Math.min(D.z1 - 0.35, HIGH.seat + 0.85);
  const W = (x, y, z) => [cx + x, y0 + y, cz + z];
  const zone = (p) => {
    const x = p[0] - cx, z = p[2] - cz;
    if (z > D.z1 && Math.abs(x) < side) return 'back';
    if (Math.abs(x) < D.x && z > foot + 0.3 && z <= D.z1) return 'dais';
    return 'floor';
  };
  /** Waypoints from the open floor in front of the dais to p (excluding p), and the floor entry point. */
  const access = (p, from) => {
    const x = p[0] - cx, z = p[2] - cz, fx = from[0] - cx;
    const s = Math.abs(fx) > 2 ? Math.sign(fx) : x >= 0 ? 1 : -1;
    if (zone(p) === 'back') return { at: W(s * side, 0, foot - 1.2), pts: [W(s * side, 0, back - 0.5), W(s * (side - 0.8), 0, back)] };
    const behind = z > HIGH.z;
    const ex = behind ? s * end : Math.max(-D.x + 1, Math.min(D.x - 1, x));
    const pts = [W(ex, D.h, D.z0 + 0.2)];
    if (behind) { pts.push(W(ex, D.h, front), W(ex, D.h, rear)); if (z < rear - 0.2) pts.push(W(x, D.h, rear)); }
    return { at: W(ex, 0, foot - 0.1), pts };
  };
  return (a, b) => {
    const za = zone(a), zb = zone(b);
    if (za === 'floor' && zb === 'floor') return base(a, b);
    if (za === zb) {
      if (za === 'dais' && (a[2] - cz > HIGH.z) !== (b[2] - cz > HIGH.z)) {
        const s = a[0] + b[0] - 2 * cx >= 0 ? 1 : -1, q = [W(s * end, D.h, front), W(s * end, D.h, rear)];
        return a[2] - cz > HIGH.z ? q.reverse() : q;
      }
      return [];
    }
    const A = za === 'floor' ? { at: a, pts: [] } : access(a, b), B = zb === 'floor' ? { at: b, pts: [] } : access(b, a);
    const out = [];
    if (za !== 'floor') out.push(...A.pts.slice().reverse(), A.at);
    out.push(...base(A.at, B.at));
    if (zb !== 'floor') out.push(B.at, ...B.pts);
    return out;
  };
}

const back0 = (DAIS.z1 + BACKWALL) / 2;
export function hookCrowd(room, ctx) {
  ctx.services.use?.('npcs', (n) => {
    try {
      if (typeof n?.wrapHallRouter === 'function') {
        if (room.crowdHooked) return;
        room.crowdHooked = n.wrapHallRouter((base) => daisRouter(base, room.cx, room.y, room.cz));
        if (room.crowdHooked) return;
      }
      const sim = n?.sim, P = sim?.places;
      if (!P?.hall || typeof P.hallRoute !== 'function' || P.hallsDais) return;
      const base = P.hallRoute.bind(P);
      // stand down if the simulation already knows its way around the dais
      const probe = base(room.W(0, 0, 31), room.W(0, 0, back0));
      if (probe.some((q) => Math.abs(q[0] - room.cx) > DAIS.x)) return;
      P.hallRoute = daisRouter(base, room.cx, room.y, room.cz);
      P.hallsDais = true;
      sim.router?.setHall?.(P.hall);
    } catch (e) { console.warn('[halls] crowd routing hook skipped', e); }
  });
}
