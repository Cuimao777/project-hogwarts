// Portal-aware selection of the cells worth drawing from a given eye position.
// Pure data: works without a GPU so that it can be exercised headlessly.

const SOLID = new Set(['oak', 'heavy', 'fine', 'stone', 'panel', 'books']);
const SOLID_CUSTOM = new Set(['stone', 'panel', 'books', 'dresser', 'moon']);

/** Does this door hide what lies behind it while shut? */
export function opaqueDoor(d) {
  if (!d || !d.v || d.o.exterior) return false;
  if (d.o.see !== undefined) return !d.o.see;
  return d.o.leaf ? SOLID_CUSTOM.has(d.style) : SOLID.has(d.style);
}
export const shut = (d) => !!d && !d.open && d.t <= 0.001;

const isPass = (c) => c.S.kind === 'passage';
const isCirc = (c) => !!(c.S.circ || c.core || c.ext);

export function boxDist(c, p) {
  const S = c.S, b = S.bb;
  const dx = Math.max(b[0] - p[0], 0, p[0] - b[2]), dz = Math.max(b[1] - p[2], 0, p[2] - b[3]), dy = Math.max(S.y - p[1], 0, p[1] - S.y - S.h);
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

export class Visibility {
  /** cellOf(S) maps a layout space to a cell (ours or a stand-in for foreign rooms). */
  constructor(W, cellOf) {
    this.W = W; this.cellOf = cellOf;
    this.G = new Map();      // cell -> edges
    this.peek = 7;           // closed doors of the current cell nearer than this keep the room behind drawn
    this.slack = 1.6;        // metres the eye may travel before the next selection
    this.cap = 40;
    this.ahead = [];         // cells likely needed soon (prefetch)
    this.build();
  }

  edges(c) { let e = this.G.get(c); if (!e) this.G.set(c, (e = [])); return e; }

  build() {
    const W = this.W, L = W.L, of = (S) => (S && S.F ? this.cellOf(S) : null);
    const all = [];
    const link = (a, b, o) => {
      if (!a || !b || a === b) return null;
      for (const e of this.edges(a)) if (e.to === b && (e.kind !== 'door' || o.kind !== 'door' ? e.kind === o.kind && (e.kind !== 'vert' || Math.hypot(e.x - o.x, e.z - o.z) < 1) : Math.hypot(e.x - o.x, e.z - o.z) < Math.max(1.2, o.hw) && Math.abs(e.y - o.y) < 2)) return e.g;
      const g = { a, b, door: null, ...o };
      this.edges(a).push({ to: b, g, kind: g.kind, x: g.x, z: g.z, y: g.y, hw: g.hw, nx: g.nx, nz: g.nz });
      this.edges(b).push({ to: a, g, kind: g.kind, x: g.x, z: g.z, y: g.y, hw: g.hw, nx: -g.nx, nz: -g.nz });
      all.push(g); return g;
    };
    const chan = new Map();
    for (const c of L.cores) if (c.vcell) for (const P of c.gates || []) chan.set(P, c.vcell);

    // doorways
    const portal = (P) => {
      if (!P.link || P.link.off || P.recess || !P.p || !P.n) return;
      const a = of(P.space), b = chan.get(P) || of(P.tunnel || P.other);
      if (!a || !b) return;
      const spec = P.spec, w = Math.max(P.width || 2, spec?.w || 0, P.fwidth || 0, P.tunnel?.width || 0);
      // skew tunnel mouths are wider than the nominal opening
      let k = 1; if (P.axis) k = 1 / Math.max(0.5, Math.abs(P.axis[0] * P.n[0] + P.axis[1] * P.n[1]));
      let x = P.p[0], z = P.p[1];
      if (P.twin?.p && !P.tunnel) { x = (x + P.twin.p[0]) / 2; z = (z + P.twin.p[1]) / 2; }
      link(a, b, { kind: 'door', x, z, y: P.y ?? P.space.y, hw: (w * k) / 2 + 0.15, h: Math.max(P.height || 3, spec?.h || 0), nx: -P.n[0], nz: -P.n[1], link: P.link, P });
    };
    for (const S of L.spaces) if (!S.dead) for (const P of S.portals) if (S.kind !== 'passage' && S.kind !== 'core') portal(P);
    for (const S of L.spaces) if (!S.dead) for (const P of S.portals) if (S.kind === 'passage' || S.kind === 'core') portal(P);
    for (const c of L.cores) for (const P of c.gates || []) portal(P);

    // stairs that pass openly between storeys
    for (const c of L.cores) {
      if (c.type === 'helix' && !c.enclosed) for (const h of c.flights) link(of(h.flight.A), of(h.flight.B), { kind: 'vert', x: c.c[0], z: c.c[1], y: h.y1, hw: c.R + 0.5, nx: 0, nz: 0 });
      else if (c.type === 'inline') link(of(c.lo), of(c.hi), { kind: 'vert', x: (c.a[0] + c.b[0]) / 2, z: (c.a[1] + c.b[1]) / 2, y: c.y1, hw: Math.hypot(c.b[0] - c.a[0], c.b[1] - c.a[1]) / 2 + 1, nx: 0, nz: 0 });
      else if (c.type === 'channel' && c.vcell) for (const S of [c.lo, c.hi]) {
        const o = of(S); if (!o || this.edges(o).some((e) => e.to === c.vcell)) continue;
        const q = S === c.lo ? c.way[0] : c.way[c.way.length - 1];
        link(o, c.vcell, { kind: 'free', x: q[0], z: q[2], y: q[1], hw: 3, nx: 0, nz: 0 });
      } else if (c.type === 'helix' && c.enclosed) {
        // stops without a gate open straight through the floor or ceiling
        const me = of(c.space);
        for (const s of c.stops) { const o = of(s.S); if (me && o && !(c.gates || []).some((P) => P.space === s.S)) link(o, me, { kind: 'vert', x: c.c[0], z: c.c[1], y: s.y, hw: c.R + 0.5, nx: 0, nz: 0 }); }
      } else if (c.type === 'dogleg' && c.stackedAbove) {
        const o = L.cores.find((q) => q !== c && q.type === 'dogleg' && Math.abs(q.y0 - c.y1) < 0.1 && Math.hypot(q.mouth[0] - c.mouth[0], q.mouth[1] - c.mouth[1]) < 0.1);
        if (o) link(of(c.space), of(o.space), { kind: 'vert', x: c.mouth[0], z: c.mouth[1], y: c.y1, hw: 4, nx: 0, nz: 0 });
      }
    }
    // passages that open into one another
    const passes = W.cells.filter(isPass);
    for (let i = 0; i < passes.length; i++) for (let j = i + 1; j < passes.length; j++) {
      const A = passes[i].S, B = passes[j].S, a = A.bb, b = B.bb;
      if (a[0] > b[2] + 0.3 || b[0] > a[2] + 0.3 || a[1] > b[3] + 0.3 || b[1] > a[3] + 0.3 || Math.abs(A.y - B.y) > 2) continue;
      link(passes[i], passes[j], { kind: 'free', x: (Math.max(a[0], b[0]) + Math.min(a[2], b[2])) / 2, z: (Math.max(a[1], b[1]) + Math.min(a[3], b[3])) / 2, y: A.y, hw: 2, nx: 0, nz: 0 });
    }
    // bridges across open air
    for (const l of L.links) if (!l.off && l.bridge) {
      const end = (S) => { const P = l.portals.find((q) => q.space === S); return of(P?.tunnel || S); };
      link(end(l.A), end(l.B), { kind: 'free', x: l.mid[0], z: l.mid[1], y: l.A.y, hw: 3, nx: 0, nz: 0, far: true });
    }

    // remaining adjacency declared by the world or by packs
    const reach = (a, b) => {
      const seen = new Set([a]), q = [a];
      while (q.length) for (const e of this.edges(q.pop())) {
        if (e.to === b) return true;
        if (!seen.has(e.to) && (isPass(e.to) || (e.g.link?.through || []).includes(e.to.S))) { seen.add(e.to); q.push(e.to); }
      }
      return false;
    };
    const cells = [...W.cells, ...[...this.G.keys()].filter((c) => c.ext)];
    for (const c of cells) for (const n of c.nb || []) {
      if ((c.ext && !c.id) || reach(c, n)) continue;
      const o = c.ext ? n : c;
      link(c, n, { kind: 'free', x: o.c[0], z: o.c[2], y: o.S.y, hw: 4, nx: 0, nz: 0 });
    }
    this.all = all;
    this.bindDoors();
  }

  bindDoors() {
    const D = this.W.doors; this.nDoors = D ? D.list.length : 0;
    if (!D) return;
    const byLink = new Map();
    for (const g of this.all) { g.door = null; g.solid = false; if (g.link) { if (!byLink.has(g.link)) byLink.set(g.link, []); byLink.get(g.link).push(g); } }
    for (const d of D.list) {
      d.sides = null; d.gate = null;
      let cand = d.o.link ? byLink.get(d.o.link) : null;
      if (d.o.exterior) { const l = d.o.link; continue; }
      if (!cand) cand = d.cell && !d.cell.ext && !d.o.tags?.includes('passage') ? this.edges(d.cell).map((e) => e.g).filter((g) => g.kind === 'door' && !g.door) : [];
      let best = null, bd = d.o.link ? 1e9 : 1.5;
      for (const g of cand) { const q = Math.hypot(g.x - d.pos[0], g.z - d.pos[2]) + Math.abs(g.y - d.pos[1]); if (q < bd) { bd = q; best = g; } }
      if (!best) { if (d.cell) d.sides = [d.cell, ...[...(d.cell.nb || [])].filter((n) => boxDist(n, [d.pos[0], d.pos[1] + 1, d.pos[2]]) < 3)]; continue; }
      best.door = d; best.solid = opaqueDoor(d); d.gate = best; d.sides = [best.a, best.b];
    }
  }

  /**
   * Cells visible from p standing in `cur`. add(c, priority).
   * Fills this.ahead with [cell, priority] pairs worth preparing.
   */
  select(p, cur, range, add) {
    if ((this.W.doors?.list.length || 0) !== this.nDoors) this.bindDoors();
    const ex = p[0], ez = p[2], slack = this.slack;
    const best = new Map(), out = new Map(), ahead = new Map();
    const put = (c, d) => { const v = out.get(c); if (v === undefined || d < v) out.set(c, d); };
    const pre = (c, d) => { if (c.ext || c.noStream) return; const v = ahead.get(c); if (v === undefined || d < v) ahead.set(c, d); };
    const q = [{ c: cur, cost: 0, hops: 0, vert: 0, rooms: 0, wedge: null, y: p[1] - 1.6, from: null, len: 0 }];
    let guard = 0;
    while (q.length && guard++ < 400) {
      let bi = 0; for (let i = 1; i < q.length; i++) if (q[i].cost < q[bi].cost) bi = i;
      const s = q[bi]; q[bi] = q[q.length - 1]; q.pop();
      const c = s.c;
      put(c, s.cost);
      const n0 = best.get(c) || 0; if (n0 >= 3) continue; best.set(c, n0 + 1);
      for (const e of this.edges(c)) {
        const n = e.to, g = e.g;
        if (n === s.from && e.kind !== 'door') continue;
        if (n === s.from && s.via === g) continue;
        if (n === cur) continue;
        // rooms of other teams: look in, and through them only along the same storey
        if (c.ext && s.hops > 0 && (e.kind !== 'door' || Math.abs(e.y - s.y) > 3 || !s.wedge)) continue;
        if (n.ext && s.hops > 1) continue;
        const dx = e.x - ex, dz = e.z - ez, hd = Math.sqrt(dx * dx + dz * dz);
        const d = boxDist(n, p);
        if (d > range && s.hops > 0) continue;
        const pass = isPass(n);
        let hops = s.hops + (pass ? 0 : 1), vert = s.vert, rooms = s.rooms, wedge = s.wedge, y = s.y;
        let step = pass ? 0.5 : isCirc(n) ? 3 : 8;

        // closed leaves
        if (g.solid && shut(g.door)) {
          if (hd < 30) { pre(n, hd + s.cost * 0.5); if (pass) for (const f of this.edges(n)) if (f.to !== c) pre(f.to, hd + s.cost * 0.5 + 1); }
          if (s.hops === 0 && hd < this.peek + e.hw && Math.abs(e.y - s.y) < 3) {
            put(n, 6 + hd);
            if (pass) for (const f of this.edges(n)) if (f.to !== c) put(f.to, 7 + hd);
          }
          continue;
        }

        if (e.kind === 'vert') {
          vert++;
          const lim = s.hops === 0 ? 1e9 : vert > 1 ? 4 : 12;
          if (hd - e.hw > lim || vert > 2) { if (hd < 20) pre(n, 20 + hd); continue; }
          if (wedge && !inWedge(wedge, ex, ez, e.x, e.z, e.hw + 1)) continue;
          wedge = null; step = 6; y = n.S.y;
        } else if (e.kind === 'free') {
          if (g.far) { if (s.hops > 1) continue; }
          else if (s.hops > 2 && hd > 20) continue;
          if (s.hops > 0 && wedge && !g.far && !inWedge(wedge, ex, ez, e.x, e.z, e.hw + 2)) continue;
          if (c.core || n.core) { if (Math.abs(e.y - s.y) > 3.5) { vert++; if (vert > 1 && s.hops > 0) continue; step += 8; } y = e.y; }
          if (!pass) wedge = null;
        } else {
          // leaving a stair shaft on another storey
          if (c.core && Math.abs(e.y - s.y) > 3.5) {
            if (s.hops === 0) { if (Math.abs(e.y - s.y) > 9) { pre(n, 25); continue; } }
            else {
              vert++;
              if (vert > 1 || s.len > 14 || (c.core.type === 'helix' && Math.abs(e.y - s.y) > 7)) { if (s.len < 20) pre(n, 20 + s.len); continue; }
              step += 10;
            }
            wedge = null;
          }
          y = e.y;
          const w = clip(wedge, ex, ez, e, slack);
          if (w === false) {
            if (s.hops === 0) { /* behind the eye's own wall plane: keep it anyway */ wedge = null; }
            else { if (hd < 18 && s.hops <= 2) pre(n, 10 + hd); continue; }
          } else wedge = w;
        }
        if (!isCirc(n)) rooms++;
        // enclosed rooms seen through other enclosed rooms
        if (rooms > 2 && hd > 14) continue;
        if (rooms > 3) continue;
        const len = s.len + (s.at ? Math.hypot(e.x - s.at.x, e.z - s.at.z) : hd);
        const cost = Math.max(d, s.cost + step);
        if (s.hops > 0) {
          const lim = n.hero || c.hero || isCirc(n) ? range : range * 0.75;
          if (cost > lim || hops > 7) { if (cost < lim + 10) pre(n, cost); continue; }
          if (!isCirc(n) && s.hops >= 2 && hd > 30) continue;
        }
        if (c.ext && s.hops > 0) { put(n, cost + 5); if (pass) for (const f of this.edges(n)) if (f.to !== c) put(f.to, cost + 6); continue; }
        q.push({ c: n, cost, hops, vert, rooms, wedge, y, from: c, via: g, at: e, len: (pass && s.at && c.core) ? s.len : len });
      }
    }
    let list = [...out];
    if (list.length > this.cap) { list.sort((a, b) => a[1] - b[1]); for (const [c, d] of list.slice(this.cap)) pre(c, d); list = list.slice(0, this.cap); }
    for (const [c, d] of list) add(c, d);
    // everything one step beyond what is drawn nearby
    for (const [c, d] of list) if (d < 25) for (const e of this.edges(c)) if (!out.has(e.to) && !(c.ext && c !== cur)) pre(e.to, d + 12);
    this.ahead = [...ahead].filter(([c]) => !out.has(c)).sort((a, b) => a[1] - b[1]);
    return out;
  }
}

// A wedge is the pair of half-planes bounding everything an eye inside a disc of radius `slack` can see through a chain of openings.
// Each plane: [px, pz, nx, nz] with the normal pointing into the visible region.

function plane(ax, az, bx, bz, ix, iz) {
  let nx = -(bz - az), nz = bx - ax; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
  if ((ix - ax) * nx + (iz - az) * nz < 0) { nx = -nx; nz = -nz; }
  return [ax, az, nx, nz];
}
const side = (P, x, z) => (x - P[0]) * P[2] + (z - P[1]) * P[3];
function inWedge(w, ex, ez, x, z, r) { for (const P of w) if (side(P, x, z) < -r) return false; return true; }

/** Returns the narrowed wedge, null for "unrestricted", or false when hidden. */
function clip(w, ex, ez, e, slack) {
  const tx = -e.nz, tz = e.nx;
  const front = (ex - e.x) * -e.nx + (ez - e.z) * -e.nz; // distance of the eye on the near side
  let ax = e.x - tx * e.hw, az = e.z - tz * e.hw, bx = e.x + tx * e.hw, bz = e.z + tz * e.hw;
  if (w) {
    // clip the opening against both planes
    let t0 = 0, t1 = 1;
    for (const P of w) {
      const da = side(P, ax, az) + 0.3, db = side(P, bx, bz) + 0.3;
      if (da < 0 && db < 0) return false;
      if (da < 0) t0 = Math.max(t0, da / (da - db)); else if (db < 0) t1 = Math.min(t1, da / (da - db));
    }
    if (t1 <= t0) return false;
    const ux = bx - ax, uz = bz - az;
    bx = ax + ux * t1; bz = az + uz * t1; ax += ux * t0; az += uz * t0;
  }
  if (front < -slack) return false;
  if (front < slack) return w;
  const mx = (ax + bx) / 2, mz = (az + bz) / 2;
  // outer tangents of the eye disc through each jamb
  const tang = (x, z, ox, oz) => {
    const dx = x - ex, dz = z - ez, d = Math.hypot(dx, dz) || 1;
    let px = -dz / d, pz = dx / d;
    if ((ox - x) * px + (oz - z) * pz < 0) { px = -px; pz = -pz; }
    return plane(ex + px * slack, ez + pz * slack, x, z, mx, mz);
  };
  const A = tang(ax, az, bx, bz), B = tang(bx, bz, ax, az);
  if (!w) return [A, B];
  return w.length >= 8 ? [...w.slice(2), A, B] : [...w, A, B];
}
