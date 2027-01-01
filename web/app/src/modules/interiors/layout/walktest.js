// Drives a character body along nav paths with collision.moveCharacter.

export function walkPath(C, pts, o = {}) {
  const speed = o.speed || 4, dt = o.dt || 1 / 30;
  const body = { position: [pts[0][0], pts[0][1] + 0.05, pts[0][2]], velocity: [0, 0, 0], radius: o.radius || 0.3, height: 1.75 };
  for (let i = 0; i < 5; i++) C.moveCharacter(body, dt);
  let i = 1, best = Infinity, stall = 0, t = 0;
  while (i < pts.length) {
    const p = body.position, q = pts[i], dx = q[0] - p[0], dz = q[2] - p[2], d = Math.hypot(dx, dz);
    if (d < (o.tol || 0.35)) { i++; best = Infinity; stall = 0; continue; }
    const s = Math.min(speed, d / dt);
    body.velocity[0] = (dx / d) * s; body.velocity[2] = (dz / d) * s;
    o.tick?.(body, dt);
    C.moveCharacter(body, dt); t += dt;
    if (d < best - 0.05) { best = d; stall = 0; } else stall += dt;
    if (stall > 1.5) return { ok: false, why: 'stuck', at: p.slice(), target: q, i };
    if (p[1] < Math.min(q[1], pts[i - 1][1]) - 3) return { ok: false, why: 'fell', at: p.slice(), target: q, i };
  }
  const end = pts[pts.length - 1];
  if (Math.abs(body.position[1] - end[1]) > 1.2) return { ok: false, why: 'height', at: body.position.slice(), target: end, i };
  return { ok: true, t, at: body.position };
}

export function edgePoints(nav, e) { return [nav.getNode(e.a).pos, ...(e.points || []), nav.getNode(e.b).pos]; }
