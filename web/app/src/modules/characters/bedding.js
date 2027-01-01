// Bedding for people asleep in bed: a pillow and a quilt shaped over the body.
// While tucked in, the character renderer draws only the head, resting where this module says.
import { m4 } from '../../engine/math.js';
import { roomOwner } from '../../world/ownership.js';

const lin = (hex) => [1, 3, 5].map((i) => Math.pow(parseInt(hex.slice(i, i + 2), 16) / 255, 2.2));
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (i, j, s) => { const v = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };

// head: where the head rests [height above the mattress, offset along the bed]; hw: half width of the cover; foot: end of the cover
const STYLES = {
  gryffindor: { dressed: true, hw: 0.6, foot: 0.96, base: 0.03, cloth: '#5a1a16', trim: '#5e4a30', sheet: '#c4bcac' },
  ravenclaw: { dressed: true, hw: 0.56, foot: 0.96, base: 0.035, cloth: '#6a8cb0', trim: '#4a5674', sheet: '#c6c9ce', puffy: 1 },
  slytherin: { dressed: true, hw: 0.6, foot: 0.94, base: 0.025, cloth: '#1b3528', trim: '#5c625e', sheet: '#a9ada8' },
  hufflepuff: { dressed: true, hw: 0.52, foot: 0.9, base: 0.035, cloth: '#a8823c', trim: '#6e4a2c', sheet: '#d2c8b0', patch: ['#a07e40', '#84603a', '#b0a080', '#6e6a48', '#8e5440', '#9c8a68', '#6a5440'] },
  ward: { hw: 0.45, foot: 0.94, base: 0.035, cloth: '#b9b4a6', trim: '#8d8a80', sheet: '#d8d4c8' },
  plain: { hw: 0.5, foot: 0.95, base: 0.03, cloth: '#5a3a2c', trim: '#7a6444', sheet: '#cfc8b8' },
};
// Made-up dormitory beds carry cushions in front of their pillows, so sleepers there rest a little further down and higher.
const HEAD = { dressed: [0.27, -0.47], plain: [0.19, -0.66] };

function buildMesh(ctx, S, variant) {
  const b = ctx.mesh(); b.material('npcs_bedding');
  const [hy, hz] = S.dressed ? HEAD.dressed : HEAD.plain;
  const sheet = lin(S.sheet), cloth = lin(S.cloth), trim = lin(S.trim), patch = S.patch?.map(lin);
  const side = variant ? 1 : -1;

  // ---- pillow: a soft superellipsoid with a hollow under the head
  {
    const pw = 0.38, pd = S.dressed ? 0.28 : 0.23, cz = S.dressed ? -0.12 : -0.06, tilt = S.dressed ? 0.3 : 0.16;
    const top = hy - 0.07, bot = S.dressed ? 0.02 : -0.02, cy = (top + bot) / 2, ph = (top - bot) / 2 + 0.015;
    const ct = Math.cos(tilt), st = Math.sin(tilt);
    const sq = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);
    b.grid(28, 14, (u, v) => {
      const a = u * Math.PI * 2, e = (v - 0.5) * Math.PI;
      const ce = sq(Math.cos(e), 0.6), se = sq(Math.sin(e), 1.1);
      let x = pw * ce * sq(Math.cos(a), 0.3), z = pd * ce * sq(Math.sin(a), 0.3), y = ph * se;
      // corners pinch
      const corner = Math.pow(Math.abs(Math.sin(a * 2)), 6);
      y *= 1 - 0.6 * corner; x *= 1 + 0.05 * corner; z *= 1 + 0.06 * corner;
      let Y = cy + y * ct - z * st, Z = cz + y * st + z * ct;
      if (se > 0) { const d = Math.exp(-(x * x) / 0.012 - (Z * Z) / 0.014); Y -= 0.035 * d * se; Y += 0.006 * Math.sin(x * 31 + Z * 17) * se; }
      return [x, Y, Z];
    }, { flip: true, wrapU: true, uvScale: [1.5, 0.8], onVertex: (m, u, v, p) => { m.color(sheet[0], sheet[1], sheet[2]); m.ao(0.6 + 0.4 * sm(-0.02, hy * 0.7, p[1])); } });
  }

  // ---- quilt
  const z0 = 0.1, len = S.foot - hz, L = len - z0;
  // body under the cloth: [t along, height, half width]
  const prof = [[0, 0.14, 0.12], [0.07, 0.165, 0.2], [0.18, 0.17, 0.2], [0.32, 0.15, 0.18], [0.45, 0.145, 0.18], [0.65, 0.11, 0.15], [0.82, 0.09, 0.13], [0.9, 0.125, 0.13], [0.96, 0.06, 0.12], [1, 0, 0.1]];
  const at = (t, k) => { for (let i = 1; i < prof.length; i++) if (t <= prof[i][0]) { const A = prof[i - 1], B = prof[i], f = sm(A[0], B[0], t); return A[k] + (B[k] - A[k]) * f; } return prof[prof.length - 1][k]; };
  const lift = S.dressed ? 0.05 : 0.015;
  const surf = (x, t) => {
    const z = z0 + t * L;
    const hh = at(t, 1) + lift * (1 - sm(0, 0.5, t)), w = at(t, 2);
    const cx = side * 0.05 * Math.sin(t * 3.1) + (variant ? 0.06 * sm(0.45, 0.7, t) * (1 - sm(0.8, 0.95, t)) : 0);
    const d = Math.abs(x - cx);
    // rounded crown, then cloth falling away in a soft slope
    const crown = d < w ? hh * (1 - 0.22 * (d / w) ** 2) : hh * 0.78 * Math.pow(Math.max(0, 1 - (d - w) / (0.16 + hh * 0.9)), 1.7);
    let y = crown;
    // two legs and feet read faintly through the cloth
    const legs = sm(0.5, 0.7, t) * (1 - sm(0.93, 1, t));
    y -= legs * 0.025 * Math.exp(-((x - cx) ** 2) / 0.002);
    if (variant) y += 0.05 * Math.exp(-((x - cx - 0.1) ** 2) / 0.01 - ((t - 0.68) ** 2) / 0.008);
    // folds radiating from the body
    const f = Math.sin(z * 9 + x * 11 * side + variant * 2) * 0.5 + Math.sin(z * 17 - x * 8 + 1.3) * 0.3 + Math.sin(x * 23 + z * 5) * 0.2;
    y += f * 0.02 * (0.4 + sm(0.05, 0.3, d));
    if (S.puffy) y += 0.012 * Math.abs(Math.sin(x * 15) * Math.sin(z * 15));
    const edge = 1 - sm(S.hw - 0.16, S.hw, Math.abs(x)), end = 1 - sm(0.9, 1.0, t);
    const k = edge * end;
    return [x, (S.base + Math.max(0, y)) * k - 0.05 * (1 - k), z];
  };
  const X = (v) => (v * 2 - 1) * S.hw;
  const shade = (m, c, p, k = 1) => { m.color(c[0] * k, c[1] * k, c[2] * k); m.ao(0.72 + 0.28 * sm(0, 0.16, p[1])); };
  const t0 = 0.1;
  if (patch) {
    const nx = 6, nz = 7;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const c = patch[Math.floor(hash(i, j, variant + 1) * patch.length) % patch.length];
      b.grid(4, 4, (u, v) => { const p = surf(X((i + v) / nx), t0 + ((j + u) / nz) * (1 - t0)); p[1] += 0.008 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI); return p; },
        { uvScale: [0.2, 0.2], onVertex: (m, u, v, p) => shade(m, c, p, 0.82 + 0.18 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI)) });
    }
  } else {
    b.grid(30, 26, (u, v) => surf(X(v), t0 + u * (1 - t0)), { uvScale: [1.4, 1.2], onVertex: (m, u, v, p) => shade(m, cloth, p, 0.92 + 0.08 * Math.sin(p[2] * 9 + p[0] * 11 * side)) });
    // a folded throw across the foot
    b.grid(8, 26, (u, v) => { const p = surf(X(v) * 0.995, 0.7 + u * 0.22 + v * 0.02 * side); p[1] += 0.014 + 0.006 * Math.sin(u * Math.PI) - (u === 0 || u === 1 ? 0.03 : 0); return p; }, { uvScale: [0.3, 1.2], onVertex: (m, u, v, p) => shade(m, trim, p, u > 0.2 && u < 0.3 || u > 0.7 && u < 0.8 ? 0.7 : 1) });
  }
  // turned-down sheet with a rolled edge that tucks in around the neck
  b.grid(10, 26, (u, v) => {
    const x = X(v);
    if (u < 0.4) {
      const q = u / 0.4, p = surf(x, 0), ang = (1 - q) * Math.PI * 1.1;
      const near = 1 - sm(0.1, 0.3, Math.abs(x));
      const drop = (0.05 + near * 0.1) * (1 - q);
      return [x, p[1] + 0.012 - drop - 0.02 * (1 - Math.cos(ang)) * 0.5, p[2] - 0.035 * Math.sin(ang) + near * 0.03 * (1 - q)];
    }
    const t = ((u - 0.4) / 0.6) * (t0 + 0.04), p = surf(x, t);
    p[1] += 0.012 + 0.01 * Math.sin(((u - 0.4) / 0.6) * Math.PI) - (u === 1 ? 0.025 : 0);
    return p;
  }, { uvScale: [0.3, 1.2], onVertex: (m, u, v, p) => { m.color(sheet[0], sheet[1], sheet[2]); m.ao(u < 0.4 ? 0.65 + 0.35 * (u / 0.4) : 1); } });
  return b;
}

export function createBedding(ctx, sim, getRenderer) {
  const batches = new Map(), M4 = m4.create();
  let timer = 0, sig = -1, tucked = [];
  const CAP = 48;

  const styleOf = (a) => {
    const r = a.roomRec; if (!r) return 'plain';
    if (r.kind === 'hospital') return 'ward';
    if (r.kind === 'dorm' && a.place?.source === 'interiors' && roomOwner(r.id) === 'halls') { const h = r.house || r.id.split('_')[0]; if (STYLES[h]) return h; }
    return 'plain';
  };
  const batch = (key) => {
    let B = batches.get(key);
    if (!B) {
      if (!ctx.materials.has('npcs_bedding')) ctx.materials.register('npcs_bedding', { pattern: 'cloth', color: [1, 1, 1], color2: [0.82, 0.82, 0.82], roughness: 0.95, sheen: 0.35, specular: 0.25, doubleSided: true, interior: true, snow: 0 });
      const [s, v] = key.split(':');
      B = { b: ctx.scene.addInstances(buildMesh(ctx, STYLES[s], +v), { name: 'npcs_bedding_' + key, capacity: CAP, count: 0, dynamic: true, layers: 'interior', castShadow: false, maxDistance: 60 }), n: 0 };
      batches.set(key, B);
    }
    return B;
  };

  return {
    reset() { timer = 0; sig = -1; },
    update(dt) {
      if (!getRenderer()?.canTuck) return;
      timer -= dt;
      if (timer > 0 && dt > 0) return;
      timer = 0.25;
      const L = []; let s = 0;
      for (const a of sim.near) {
        if (a.anim !== 'sleep' || a.seated || a.hidden || a.seatKind !== 'bed' || a.camD > 45 || !a.indoors) continue;
        L.push(a); s = (s * 31 + a.id + Math.round(a.x * 10)) % 1e9;
        if (L.length >= 96) break;
      }
      s += L.length * 7919;
      if (s === sig) return;
      sig = s;
      for (const a of tucked) a.tuck = null;
      tucked = L;
      for (const B of batches.values()) B.n = 0;
      for (const a of L) {
        const st = styleOf(a), S = STYLES[st], B = batch(st + ':' + (a.r2 < 0.5 ? 0 : 1));
        if (B.n >= CAP) continue;
        const [hy, hz] = S.dressed ? HEAD.dressed : HEAD.plain;
        const k = Math.min(1.1, Math.max(0.85, a.p.appearance.height / 1.7));
        const sy = 0.92 + (k - 0.85) * 0.5 + (a.p.appearance.build || 0) * 0.05;
        const sz = S.dressed ? 1 : Math.min(1.04, 0.8 + k * 0.2);
        const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw);
        m4.compose([a.x + fx * hz, a.y + a.seatHeight, a.z + fz * hz], a.yaw, [1, sy, sz], M4);
        const i = B.n++;
        B.b.setMatrix(i, M4);
        const v = 0.9 + a.r1 * 0.15; B.b.setColor(i, v, v, v);
        if (a.lightGroup != null) B.b.setLightGroup(i, a.lightGroup);
        a.tuck = [0, a.seatHeight + hy * sy, hz, S.dressed ? 0.4 : 0.22];
      }
      for (const B of batches.values()) B.b.setCount(B.n);
    },
  };
}
