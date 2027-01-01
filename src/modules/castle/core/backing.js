// Opaque depth backing behind see-through glazing while that glazing shows an impostor.
// Transparent impostors write no depth, so without this, flames, smoke and glints behind a building would show through.
import { Geo } from './geo.js';

const VERT = /* wgsl */`
fn customVertex(v: ptr<function, VertexData>) {
  let wi = u32((*v).user.x + 0.5);
  let W0 = c_win(wi, 0u); let W2 = c_win(wi, 2u); let W3 = c_win(wi, 3u);
  let flags = u32(W2.w + 0.5);
  let n = (*v).worldNormal;
  let T = c_frameT(n);
  let c = (*v).worldPos - T * (*v).uv.x + vec3f(0.0, W0.y * 0.5 - (*v).uv.y, 0.0);
  var on = W3.w < 0.02;
  if (!on && W3.w < 1.5 && (flags & 16u) == 0u) {
    let d0 = ccfg.c.z * select(1.0, 2.5, (flags & 32u) != 0u);
    on = distance(c, view.camPos.xyz) - W0.y > d0 * 1.6;
  }
  if (!on) { (*v).worldPos = c; }
}`;
const SURF = /* wgsl */`fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) { (*s).albedo = vec3f(0.0); (*s).specular = 0.0; (*s).roughness = 1.0; (*s).snowMask = 0.0; (*s).wetMask = 0.0; }`;

export async function createBacking(C, ctx, M) {
  const g = C.backing;
  if (!g || !g.ni) return null;
  C.backing = null;
  const sh = await M.makeShader({ name: 'castle_backing', vertex: VERT, surface: SURF });
  if (!sh || sh.failed) return null;
  const mat = ctx.materials.register('castle_backing', { color: [0, 0, 0], roughness: 1, moss: 0, snow: 0, wet: 0, castShadow: false, shader: sh });
  return ctx.scene.add(g.build(), { name: 'castle.backing', material: mat, shader: sh, castShadow: false, shelter: false, layers: 'noReflect' });
}

/** Record one backing pane. `g` holds the window frame (origin at bottom centre on the outer face). */
export function addBacking(C, g, outline, z, rec, sx = 1, sy = 1, h = 1) {
  const b = (C.backing ||= new Geo(4096, 1));
  b.M.set(g.M); b.flip = g.flip; b.mat('dark').user(rec, 0);
  const e = 0.04;
  b.fill(outline.map((p) => [p[0] * sx + Math.sign(p[0]) * e, p[1] * sy + (p[1] > h * 0.5 ? e : -e)]), z, false, (x, y) => [x, y]);
}
