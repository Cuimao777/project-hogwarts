// The ornate door that grows out of the corridor wall. Local frame: origin at the foot of the opening on the wall, +Z into the corridor.
import { m4, lerp } from '../../../engine/math.js';
import { Geo, archPts, archRise, bezier } from '../kit/geo.js';
import { SURF_WGSL } from '../kit/shade.js';

const PI = Math.PI, TAU = PI * 2;
export const DOOR = { w: 2.6, h: 4.0, pointed: 0.5, z: 0.10, depth: 0.34, hinge: 0.2 };
DOOR.rise = archRise(DOOR.w, DOOR.pointed); DOOR.spring = DOOR.h - DOOR.rise;
export const outline = (seg = 14) => archPts(DOOR.w, DOOR.spring, DOOR.pointed, seg, 0);

const REVEAL = SURF_WGSL + /* wgsl */`
struct EnDoor { a: vec4f, o: vec4f, r: vec4f }; // a: progress, glow ; o: origin ; r: right axis
@group(3) @binding(3) var<uniform> enDU: EnDoor;
fn enField(p: vec2f) -> f32 {
  let q = vec2f(abs(p.x), p.y);
  let n = tnoise(p * 0.45).r * 0.65 + tnoise(p * 1.7).g * 0.35;
  // signed-ish distance to the arch outline
  let dx = q.x - 1.45;
  let c = vec2f(q.x + 0.65, q.y - 2.4);
  var d = select(abs(dx), abs(length(c) - 2.1), q.y > 2.4);
  let along = select((2.4 - q.y) / 2.4 * 0.5 + 0.5, atan2(c.x, c.y) / 1.57 * 0.5, q.y > 2.4);
  return d * 0.75 + along * 0.45 + (n - 0.5) * 0.5;
}
fn enRev(p: vec2f) -> f32 { return enDU.a.x * 2.3 - 0.25 - enField(p); }
`;

export async function createDoorKit(ctx, kit) {
  const U = new Float32Array(12);
  const ubo = ctx.gpu.createBuffer({ data: U, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const sh = await ctx.renderer.createShader({
    name: 'ench_door', bindings: [...kit.bindings, { type: 'uniform', resource: ubo }], code: REVEAL,
    vertex: `fn customVertex(v: ptr<function, VertexData>) {
      let rel = (*v).worldPos - enDU.o.xyz; let r = enDU.r.xyz; let n = vec3f(-r.z, 0.0, r.x);
      let p = vec2f(dot(rel, r), rel.y);
      (*v).user = p;
      if (enDU.a.x < 0.999) { let k = smoothstep(0.0, 0.7, enRev(p)); (*v).worldPos -= n * max(dot(rel, n) - 0.01, 0.0) * (1.0 - k) * 0.9; }
    }`,
    surface: `fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {
      enSurface(si, s);
      if (enDU.a.x < 0.999) {
        let d = enRev(si.user);
        (*s).alpha = select(0.0, 1.0, d > 0.0);
        let e = 1.0 - smoothstep(0.0, 0.07, d);
        let stoneK = 1.0 - smoothstep(0.1, 0.8, d);
        let vein = (1.0 - smoothstep(0.0, 0.04, abs(tnoise(si.user * 0.8).r - 0.5))) * stoneK;
        (*s).albedo = mix((*s).albedo, vec3f(0.17, 0.16, 0.15) * (0.7 + 0.6 * tnoise(si.user * 2.0).g), stoneK * 0.85);
        (*s).metallic *= 1.0 - stoneK; (*s).roughness = mix((*s).roughness, 0.85, stoneK);
        (*s).emissive = (*s).emissive * (1.0 - stoneK) + vec3f(1.0, 0.60, 0.24) * (e * e * 4.0 + vein * 1.2) * enDU.a.y;
      }
    }`,
    shade: kit.worldShade,
  });
  return {
    sh,
    set(progress, glow, o, yaw) { U[0] = progress; U[1] = glow; U[4] = o[0]; U[5] = o[1]; U[6] = o[2]; U[8] = Math.cos(yaw); U[9] = 0; U[10] = -Math.sin(yaw); ctx.gpu.write(ubo, U); },
  };
}

/** Stone and gilt surround. `inner` builds the plainer version seen from inside a pocket room. */
export function buildSurround(mats, o = {}) {
  const g = new Geo(mats, 8192);
  const path = outline(16), D = o.depth ?? DOOR.depth, S = o.scale ?? 1;
  const stone = o.stone || 'trim';
  // deep moulded archivolt
  const k = 0.46 * S;
  const P = (a, z, ao = 1, w = 0, c = 0) => [a * k, z * D, ao, w, c];
  const prof = [P(0, 0, 0.5, 0, 0.5), P(0, 0.55, 0.7, 0, 0.3), P(0.06, 0.62, 0.9, 0.3, 0), P(0.16, 0.66, 1, 0.6, 0), P(0.24, 0.62, 0.8, 0, 0.3), P(0.3, 0.66, 0.8, 0, 0.3),
    P(0.42, 0.8, 1, 0.2, 0.1), P(0.62, 0.9, 1, 0.3, 0), P(0.7, 0.98, 1, 0.7, 0), P(0.8, 1.0, 1, 0.8, 0), P(0.9, 0.92, 1, 0.5, 0), P(0.96, 0.7, 0.9, 0, 0.2), P(1, 0.6, 0.8, 0, 0.3), P(1.04, 0, 0.6, 0, 0.5)];
  g.m(stone);
  g.sweep(path, prof, { closed: false, side: -1, seg: (s) => (s === 5 ? { mat: 'giltCarve', fit: 0.36, v0: 0, v1: 0.5 } : s === 6 ? { mat: 'giltCarve', fit: 0.36, v0: 0.5, v1: 1 } : s === 2 || s === 8 ? { mat: 'gilt' } : null) });
  // engaged colonnettes
  for (const s of [-1, 1]) {
    const x = s * (DOOR.w / 2 + k * 0.55), z = D * 0.86;
    g.m(stone);
    g.cblock(s * (DOOR.w / 2 + k * 0.52), 0, D * 0.55, k * 1.12, 0.32, D * 1.15, 0.02);
    g.cblock(s * (DOOR.w / 2 + k * 0.52), 0.32, D * 0.52, k * 1.06, 0.08, D * 1.08, 0.02);
    for (const [ox, oz, r] of [[-0.09, 0.0, 0.045], [0.09, 0.02, 0.05]]) {
      const cx = x + s * ox * S, cz = z + oz;
      g.m('marbleDark'); g.cyl(cx, 0.5, cz, r, r, DOOR.spring - 0.72, 12, { caps: false });
      g.m('gilt');
      g.rev([[r * 1.6, 0.4], [r * 1.7, 0.43], [r * 1.3, 0.47], [r * 1.4, 0.5], [r, 0.54]], { seg: 12, x: cx, z: cz });
      g.rev([[r, DOOR.spring - 0.26], [r * 1.3, DOOR.spring - 0.24], [r * 1.05, DOOR.spring - 0.2], [r * 1.3, DOOR.spring - 0.1], [r * 1.8, DOOR.spring - 0.04]], { seg: 12, x: cx, z: cz });
      for (const y of [1.0, 1.6]) if (y < DOOR.spring - 0.4) g.rev([[r, y], [r * 1.35, y + 0.02], [r, y + 0.04]], { seg: 12, x: cx, z: cz });
    }
    g.m(stone); g.cblock(s * (DOOR.w / 2 + k * 0.52), DOOR.spring - 0.05, D * 0.58, k * 1.14, 0.1, D * 1.25, 0.02);
  }
  // keystone with emblem
  const top = DOOR.h + k * 0.55;
  g.m(stone);
  g.slab([[-0.16, DOOR.h - 0.04], [0.16, DOOR.h - 0.04], [0.24, DOOR.h + k * 1.25], [-0.24, DOOR.h + k * 1.25]], 0, D * 1.12);
  g.at([0, top + 0.02, D * 1.12], [PI / 2, 0, 0], () => {
    g.m('gilt'); g.ring(0, 0.01, 0, 0.15, 0.025, 24, 6);
    g.rev([[0.14, 0], [0.13, 0.015], [0, 0.02]], { seg: 20 });
  });
  g.m('gold');
  for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; g.at([0, top + 0.02, D * 1.12 + 0.025], [0, 0, a], () => g.ell(0, 0.075, 0, 0.018, 0.05, 0.012, 6)); }
  g.m('glow', o.gem || [1, 0.7, 0.35]); g.ell(0, top + 0.02, D * 1.12 + 0.03, 0.035, 0.035, 0.02, 10);
  if (!o.plain) { g.m('gilt'); g.rev([[0.1, 0], [0.06, 0.08], [0.09, 0.14], [0.04, 0.22], [0.05, 0.26], [0, 0.42]], { seg: 10, y: DOOR.h + k * 1.25, z: D * 0.6 }); }
  // threshold
  g.m('marbleDark'); g.cbox(0, 0.006, D * 0.55, DOOR.w + 0.02, 0.012, D * 1.1 + 0.1, 0.004);
  g.m('brass'); g.box(0, 0.013, D * 1.05, DOOR.w, 0.004, 0.03);
  return g;
}

/** One leaf, hinged at the origin and extending toward +X (side=1) or -X (side=-1). */
export function buildLeaf(mats, side) {
  const g = new Geo(mats, 8192);
  const hw = DOOR.w / 2, T = 0.07;
  const full = outline(16);
  // left half of the outline shifted so the hinge is at x=0
  let pts = full.filter(([x]) => x <= 1e-6).map(([x, y]) => [x + hw, y]);
  pts = [[0.005, 0.015], ...pts.slice(1).map(([x, y]) => [Math.max(0.005, Math.min(hw - 0.004, x)), y - 0.005]), [hw - 0.004, 0.015]];
  if (side < 0) g.push(m4.compose([0, 0, 0], 0, [-1, 1, 1]));
  g.m('polish', [0.62, 0.62, 0.68]);
  g.slab(pts, -T / 2, T / 2, { back: true });
  const topAt = (x) => { for (let i = 1; i < pts.length - 2; i++) if (pts[i + 1][0] >= x) { const a = pts[i], b = pts[i + 1]; return lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0] || 1)); } return DOOR.h; };
  for (const f of [1, -1]) {
    g.push(m4.compose([0, 0, f * T / 2], 0, [1, 1, f]));
    // stiles and rails
    g.m('polish', [0.7, 0.7, 0.75]);
    const inset = (d) => { const o = [[d, d]]; for (let i = 1; i < pts.length - 1; i++) { const [x, y] = pts[i]; o.push([Math.min(hw - d, d + (x / hw) * (hw - d)), y < DOOR.spring + 0.01 && i === 1 ? y : y - d * (0.4 + (x / hw))]); } o.push([hw - d, d]); return o; };
    g.sweep(inset(0.13), [[0, 0, 0.6, 0, 0.4], [0.01, 0.02, 0.9, 0.3, 0], [0.03, 0.028, 1, 0.6, 0], [0.12, 0.028, 1, 0.4, 0], [0.125, 0, 0.8, 0, 0.2]]);
    for (const y of [1.05, 2.25]) g.cbox(hw / 2, y, 0.014, hw - 0.2, 0.12, 0.03, 0.008);
    g.cbox(hw / 2, 1.13, 0.012, 0.07, 2.2, 0.026, 0.008);
    // raised panels
    for (const [y0, y1] of [[0.2, 0.95], [1.15, 2.15]]) for (const cx of [hw * 0.29, hw * 0.71]) {
      const pw = hw * 0.3, ph = y1 - y0;
      g.m('polish', [0.8, 0.8, 0.85]);
      const q = [[cx - pw / 2 + 0.07, y0 + 0.07], [cx + pw / 2 - 0.07, y0 + 0.07], [cx + pw / 2 - 0.07, y1 - 0.07], [cx - pw / 2 + 0.07, y1 - 0.07]];
      g.sweep(q, [[0, 0.022, 1, 0.5, 0], [0.015, 0.022, 1, 0.6, 0], [0.06, 0.004, 0.7, 0, 0.4], [0.07, 0.0, 0.6, 0, 0.5]]);
      g.card(q[0][0], q[0][1], q[2][0], q[2][1], 0.022, [0, 0, pw, ph]);
      g.m('gilt');
      const my = (y0 + y1) / 2;
      g.surf(16, 2, (u, v) => { const a = u * TAU, rr = v * (0.07 + 0.025 * Math.cos(a * 8)); return [cx + Math.cos(a) * rr, my + Math.sin(a) * rr * 1.5, 0.022 + 0.015 * (1 - v)]; }, { dir: [0, 0, 1], wrap: true });
    }
    // tracery in the head
    g.m('gilt');
    for (const cx of [hw * 0.36, hw * 0.74]) {
      const w = hw * 0.3, y0 = 2.36, avail = topAt(cx - w / 2) - y0 - 0.2, rise = archRise(w, 1);
      if (avail < rise) continue;
      g.push(m4.compose([cx, y0, 0]));
      g.sweep(archPts(w, avail - rise, 1, 8, 0), [[0, 0], [0.005, 0.018], [0.025, 0.018], [0.03, 0]], { closed: true });
      g.pop();
    }
    // strap hinges
    g.m('iron', 1);
    for (const yy of [1.05, 2.25]) {
      g.slab([[0, yy - 0.035], [0.75, yy - 0.02], [0.85, yy - 0.06], [0.98, yy], [0.85, yy + 0.06], [0.75, yy + 0.02], [0, yy + 0.035]], 0.026, 0.036);
      for (const s of [-1, 1]) g.pipe(bezier([[0.45, yy, 0.034], [0.6, yy + s * 0.02, 0.034], [0.62, yy + s * 0.16, 0.02], [0.52, yy + s * 0.15, 0.02]], 8), (t) => 0.012 - t * 0.006, 5);
    }
    g.m('brass');
    for (let i = 0; i < 6; i++) for (const y of [1.05, 2.25]) g.ell(0.2 + i * 0.18, y, 0.036, 0.014, 0.014, 0.01, 6);
    // ring handle
    const hx = hw - 0.2, hy = 1.3;
    g.at([hx, hy, 0.02], [PI / 2, 0, 0], () => { g.m('brass'); g.rev([[0.09, 0], [0.085, 0.012], [0.05, 0.02], [0.03, 0.04], [0, 0.05]], { seg: 16 }); });
    g.at([hx, hy - 0.09, 0.075], [PI / 2, 0, 0], () => g.ring(0, 0, 0, 0.085, 0.014, 20, 6));
    g.pop();
  }
  if (side < 0) g.pop();
  return g;
}
