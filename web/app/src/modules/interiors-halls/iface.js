// Interfaces with staircases built by the core interiors team.

// Spiral cores rising through the house towers (matches src/modules/interiors/layout/stairs.js).
const CORES = {
  gryffindor_tower: { c: [70.54, -51.46], R: 2.1 },
  ravenclaw_tower: { c: [-121.53, -71.53], R: 2.1 },
};
// Where other core stairs cross the walls of halls rooms, used when the nav graph has not been rewritten.
const GATES = {
  kitchen_stair: { p: [-9, 64, -56], w: 3, h: 3.4, drop: 1.4, trench: 1.6 },
  dungeon_stair: { p: [14, 64, -57.3], w: 2.2, h: 3 },
  servants_stair: { p: [-34, 64, 6.5], w: 1.4, h: 2.5 },
};

/** Collect stair interfaces touching a room. */
export function stairInterfaces(room) {
  const { plan, nav } = room.ctx, out = [];
  for (const s of plan.stairs) {
    if (s.key === 'marble_stair') continue;
    s.flights.forEach((f, i) => {
      if (f.a !== room.id && f.b !== room.id) return;
      const here = f.a === room.id ? f.from : f.to, there = f.a === room.id ? f.to : f.from;
      const up = there[1] > here[1];
      const e = nav?.getEdge(`${s.id}.${i}`);
      const pts = e?.points || [];
      const core = CORES[s.building];
      if (core && s.kind === 'spiral') {
        let c = core.c, R = core.R;
        if (pts.length > 8) { // derive from the live helix path
          const mid = pts.slice(2, -2);
          let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
          for (const p of mid) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]); }
          const cc = [(x0 + x1) / 2, (z0 + z1) / 2];
          if (Math.hypot(cc[0] - c[0], cc[1] - c[1]) > 0.3) { c = cc; R = Math.max(1.5, (x1 - x0) / 2 / 0.62); }
        }
        const l = room.L([c[0], room.y, c[1]]);
        let rec = out.find((q) => q.kind === 'spiral' && Math.hypot(q.x - l[0], q.z - l[2]) < 1);
        if (!rec) {
          const a = Math.atan2(-l[2], -l[0]);
          rec = { kind: 'spiral', key: s.key, id: s.id, x: l[0], z: l[2], r: R, a, entry: [l[0] + Math.cos(a) * (R + 0.7), l[2] + Math.sin(a) * (R + 0.7)], up: false, down: false, live: pts.length > 8 };
          out.push(rec);
        }
        if (up) rec.up = true; else rec.down = true;
        (rec.flights ||= []).push({ id: `${s.id}.${i}`, key: s.key, up, secret: s.secret });
        return;
      }
      const G = GATES[s.key] || { p: here, w: Math.max(1.4, s.width), h: 3 };
      let p = G.p;
      if (pts.length > 2) { // find the crossing of the live path with our boundary
        const L = pts.map((q) => room.L(q));
        for (let k = 0; k < L.length - 1; k++) {
          const A = L[k], B = L[k + 1], ia = room.inset(A[0], A[2]), ib = room.inset(B[0], B[2]);
          if ((ia > 0) !== (ib > 0) && Math.abs(A[1]) < 2.5 && Math.abs(B[1]) < 2.5) { const t = ia / (ia - ib); p = room.W(A[0] + (B[0] - A[0]) * t, 0, A[2] + (B[2] - A[2]) * t); break; }
        }
      }
      const l = room.L(p);
      out.push({ kind: 'gate', key: s.key, id: s.id, x: l[0], z: l[2], w: G.w, h: G.h, drop: G.drop || 0, trench: G.trench || 0, up, secret: !!s.hidden, live: pts.length > 2 });
    });
  }
  return out;
}
