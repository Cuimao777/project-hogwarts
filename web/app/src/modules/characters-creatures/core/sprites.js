// Camera-facing additive glows (fireflies, eye-shine) and soft ground contact shadows.
import { writeInstance } from './rig.js';

function quad(ctx, mat) {
  const b = ctx.mesh(8); b.material(mat);
  b.vertex(-1, -1, 0, 0, 0, 1, -1, -1); b.vertex(1, -1, 0, 0, 0, 1, 1, -1); b.vertex(1, 1, 0, 0, 0, 1, 1, 1); b.vertex(-1, 1, 0, 0, 0, 1, -1, 1);
  b.quadIdx(0, 1, 2, 3);
  return b;
}
const SURF = `fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) { (*s).alpha = 1.0; }`;

class Pool {
  constructor(ctx, mesh, cap, name) { this.cap = cap; this.n = 0; this.b = ctx.scene.addInstances(mesh, { name, capacity: cap, count: 0, dynamic: true, castShadow: false, layers: 'fx', boundsPadding: 4 }); }
  begin() { this.n = 0; }
  end() { this.b.setCount(this.n); if (this.n) this.b.markDirty(0, this.n); }
}

export function getSprites(sys) { return (sys._sprites ||= makeSprites(sys)); }
async function makeSprites(sys) {
  const ctx = sys.ctx;
  const [glow, blob] = await Promise.all([
    ctx.renderer.createShader({ name: 'creatures_glow', surface: SURF,
      vertex: `fn customVertex(v: ptr<function, VertexData>) {
        let c = (*v).origin; let d = distance(c, view.camPos.xyz);
        let px = d * 2.0 * view.camFwd.w * view.viewport.w;
        let r0 = (*v).instParams.x; let r = max(r0, px * 5.0);
        (*v).worldPos = c + (view.camRight.xyz * (*v).uv.x + view.camUp.xyz * (*v).uv.y) * r;
        (*v).worldNormal = -view.camFwd.xyz;
        (*v).user = vec2f(clamp((r0 * r0) / (r * r) * 3.0, 0.45, 1.0), 0.0);
      }`,
      shade: `fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
        let r = length(si.uv); if (r > 1.0) { discard; }
        let core = exp(-r * r * 14.0); let halo = exp(-r * r * 4.0) * (1.0 - r) * 0.3;
        let I = si.instParams.y * si.user.x / max(world.world.y, 0.05);
        let f = fogEval(view.camPos.xyz, si.worldPos).a;
        return vec4f(si.color.rgb * (core + halo) * I * mix(f, 1.0, 0.3), 0.0);
      }` }),
    ctx.renderer.createShader({ name: 'creatures_contact', surface: SURF, blend: 'multiply',
      vertex: `fn customVertex(v: ptr<function, VertexData>) { (*v).worldPos = ((*v).model * vec4f((*v).uv.x, 0.0, (*v).uv.y, 1.0)).xyz; (*v).worldNormal = vec3f(0, 1, 0); }`,
      shade: `fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
        let r = length(si.uv); let a = saturate1(1.0 - r); 
        let k = a * a * (3.0 - 2.0 * a) * si.instParams.x * (1.0 - smoothstep(30.0, 60.0, si.dist));
        return vec4f(vec3f(1.0 - k), 1.0);
      }` }),
  ]);
  ctx.materials.register('creatures_glow', { color: [1, 1, 1], renderClass: 'additive', shader: glow, doubleSided: true, castShadow: false, unlit: true });
  ctx.materials.register('creatures_contact', { color: [1, 1, 1], renderClass: 'transparent', shader: blob, doubleSided: true, castShadow: false });
  const G = new Pool(ctx, quad(ctx, 'creatures_glow'), 1500, 'creatures.glow');
  G.push = (x, y, z, r, I, c) => {
    if (G.n >= G.cap) return; const f = G.b.data, o = G.b.dataOffset + G.n++ * 24;
    f[o] = 1; f[o + 1] = 0; f[o + 2] = 0; f[o + 3] = x; f[o + 4] = 0; f[o + 5] = 1; f[o + 6] = 0; f[o + 7] = y; f[o + 8] = 0; f[o + 9] = 0; f[o + 10] = 1; f[o + 11] = z;
    f[o + 12] = c[0]; f[o + 13] = c[1]; f[o + 14] = c[2]; f[o + 15] = 1; f[o + 16] = r; f[o + 17] = I;
  };
  const S = new Pool(ctx, quad(ctx, 'creatures_contact'), 128, 'creatures.contact');
  S.push = (p, q, sx, sz, k) => { if (S.n >= S.cap) return; const f = S.b.data, o = S.b.dataOffset + S.n++ * 24; writeInstance(f, o, p, q, sx, 1, sz); f[o + 16] = k; };
  sys.sprites = { glow: G, shadow: S, begin() { G.begin(); S.begin(); }, end() { G.end(); S.end(); } };
  return sys.sprites;
}
