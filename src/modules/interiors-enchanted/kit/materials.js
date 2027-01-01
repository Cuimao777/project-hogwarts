import { TEX, bakeTextures } from './texgen.js';
import { SURF_WGSL, BRDF_WGSL } from './shade.js';

// name: [tex, metres per tile, mode, color, rough, opts]
// modes: 0 tinted, 1 direct, 2 metal, 3 gilt, 4 emissive, 5 flat, 6 glazing
const DEFS = {
  // frames & armour
  gilt: ['gilt', 0.5, 3, [0.72, 0.52, 0.25], 0.36, { c2: [0.32, 0.14, 0.06], metal: 1, wear: 0.5, grime: 0.5, bump: 0.35 }],
  giltCarve: ['carving', 1, 3, [0.72, 0.52, 0.25], 0.36, { c2: [0.32, 0.14, 0.06], metal: 1, wear: 0.3, grime: 0.9, bump: 1.0 }],
  oakCarve: ['carving', 1, 0, [0.11, 0.065, 0.035], 0.55, { wear: 0.8, grime: 0.8, bump: 1.0 }],
  ebonyCarve: ['carving', 1, 0, [0.035, 0.028, 0.024], 0.35, { wear: 0.5, grime: 0.6, bump: 1.0 }],
  steel: ['metal', 0.7, 2, [0.46, 0.47, 0.49], 0.30, { c2: [0.17, 0.14, 0.115], metal: 1, wear: 0.8, grime: 0.85, bump: 0.4 }],
  steelDark: ['metal', 0.7, 2, [0.24, 0.24, 0.26], 0.32, { c2: [0.11, 0.085, 0.065], metal: 1, wear: 0.8, grime: 0.8, bump: 0.4 }],
  plate: ['metal', 0.55, 2, [0.50, 0.51, 0.53], 0.26, { c2: [0.16, 0.125, 0.10], metal: 1, wear: 0.8, grime: 0.75, bump: 0.5, macro: -1 }],
  plateDark: ['metal', 0.55, 2, [0.27, 0.27, 0.29], 0.30, { c2: [0.11, 0.085, 0.065], metal: 1, wear: 0.8, grime: 0.7, bump: 0.5, macro: -1 }],
  brass: ['metal', 0.5, 2, [0.80, 0.58, 0.28], 0.30, { c2: [0.20, 0.15, 0.08], metal: 1, wear: 0.6, grime: 0.6, bump: 0.4 }],
  gold: ['metal', 0.4, 2, [0.95, 0.70, 0.32], 0.24, { c2: [0.35, 0.22, 0.10], metal: 1, wear: 0.5, grime: 0.35, bump: 0.3 }],
  engraved: ['engraving', 1, 2, [0.82, 0.60, 0.30], 0.28, { c2: [0.25, 0.18, 0.09], metal: 1, wear: 0.3, grime: 0.5, bump: 0.8 }],
  bronze: ['metal', 0.6, 2, [0.55, 0.38, 0.22], 0.38, { c2: [0.10, 0.13, 0.10], metal: 1, wear: 0.6, grime: 0.8, bump: 0.5 }],
  copper: ['metal', 0.5, 2, [0.80, 0.45, 0.30], 0.32, { c2: [0.18, 0.12, 0.08], metal: 1, wear: 0.5, grime: 0.6, bump: 0.5 }],
  silver: ['metal', 0.4, 2, [0.80, 0.80, 0.78], 0.25, { c2: [0.25, 0.24, 0.22], metal: 1, wear: 0.5, grime: 0.5, bump: 0.3 }],
  iron: ['metal', 0.6, 2, [0.16, 0.155, 0.15], 0.5, { c2: [0.10, 0.075, 0.06], metal: 0.9, wear: 0.6, grime: 0.6, bump: 0.5 }],
  pewter: ['metal', 0.4, 2, [0.50, 0.50, 0.50], 0.42, { c2: [0.2, 0.2, 0.2], metal: 1, wear: 0.5, grime: 0.5, bump: 0.4 }],
  mail: ['mail', 0.25, 2, [0.45, 0.45, 0.46], 0.4, { c2: [0.4, 0.4, 0.4], metal: 1, wear: 0, grime: 0, bump: 1 }],
  // architecture
  stone: ['stone', 3.2, 0, [0.20, 0.18, 0.155], 0.85, { macro: 0.5, grime: 0.5, wear: 0.4 }],
  stoneWarm: ['stone', 3.2, 0, [0.24, 0.195, 0.15], 0.85, { macro: 0.5, grime: 0.5, wear: 0.4 }],
  stoneBig: ['stone', 6.4, 0, [0.19, 0.18, 0.165], 0.88, { macro: 0.6, grime: 0.5, wear: 0.4 }],
  stoneDark: ['stone', 3.2, 0, [0.11, 0.105, 0.10], 0.85, { macro: 0.5, grime: 0.5 }],
  trim: ['plaster', 2.0, 0, [0.24, 0.215, 0.18], 0.75, { macro: 0.3, grime: 0.6, wear: 0.5, bump: 0.6 }],
  trimDark: ['plaster', 2.0, 0, [0.12, 0.115, 0.11], 0.7, { macro: 0.3, grime: 0.6, wear: 0.5, bump: 0.6 }],
  flags: ['flags', 6.0, 0, [0.16, 0.145, 0.13], 0.6, { macro: 0.6, grime: 0.5 }],
  flagsBig: ['flags', 9.0, 0, [0.14, 0.13, 0.12], 0.7, { macro: 0.7, grime: 0.5 }],
  rubble: ['rubble', 3.0, 0, [0.18, 0.165, 0.15], 0.9, { macro: 0.5, grime: 0.5 }],
  plaster: ['plaster', 3.0, 0, [0.36, 0.32, 0.26], 0.9, { macro: 0.4, grime: 0.5, bump: 0.6 }],
  marble: ['marble', 2.5, 0, [0.55, 0.52, 0.47], 0.25, { grime: 0.3 }],
  marbleDark: ['marble', 2.5, 0, [0.05, 0.055, 0.065], 0.2, { grime: 0.2 }],
  // wood
  wood: ['wood', 1.2, 0, [0.16, 0.095, 0.05], 0.6, { wear: 0.6, grime: 0.5, bump: 0.6 }],
  woodH: ['wood', 1.2, 0, [0.16, 0.095, 0.05], 0.6, { wear: 0.6, grime: 0.5, bump: 0.6, aux: 1 }],
  woodDark: ['wood', 1.2, 0, [0.075, 0.045, 0.028], 0.5, { wear: 0.7, grime: 0.5, bump: 0.6 }],
  woodDarkH: ['wood', 1.2, 0, [0.075, 0.045, 0.028], 0.5, { wear: 0.7, grime: 0.5, bump: 0.6, aux: 1 }],
  woodPale: ['wood', 1.2, 0, [0.30, 0.21, 0.13], 0.7, { wear: 0.5, grime: 0.5, bump: 0.6 }],
  woodOld: ['wood', 1.2, 0, [0.15, 0.125, 0.10], 0.85, { wear: 0.5, grime: 0.6, macro: 0.4 }],
  polish: ['wood', 1.5, 0, [0.11, 0.05, 0.025], 0.28, { wear: 0.4, grime: 0.4, bump: 0.3 }],
  ebony: ['wood', 1.0, 0, [0.03, 0.025, 0.022], 0.35, { wear: 0.5, grime: 0.3, bump: 0.3 }],
  planks: ['planks', 1.7, 0, [0.12, 0.078, 0.048], 0.5, { macro: 0.5, grime: 0.5, bump: 0.6 }],
  planksOld: ['planks', 2.0, 0, [0.16, 0.13, 0.10], 0.85, { macro: 0.4, grime: 0.5 }],
  parquet: ['parquet', 3.6, 0, [0.13, 0.08, 0.048], 0.5, { macro: 0.4, grime: 0.4 }],
  panel: ['panel', 1.6, 0, [0.10, 0.058, 0.032], 0.45, { grime: 0.4, wear: 0.4 }],
  // soft
  cloth: ['cloth', 0.5, 0, [0.36, 0.36, 0.36], 0.92, { sheen: 0.35, grime: 0.4, bump: 0.5 }],
  velvet: ['cloth', 0.6, 0, [0.30, 0.30, 0.30], 0.9, { sheen: 0.6, grime: 0.4, bump: 0.3 }],
  damask: ['damask', 1.3, 0, [0.34, 0.34, 0.34], 0.8, { sheen: 0.3, grime: 0.3, bump: 0.3, macro: 0.3 }],
  leather: ['leather', 0.6, 0, [0.40, 0.40, 0.40], 0.55, { wear: 0.6, grime: 0.5, bump: 0.6 }],
  burlap: ['straw', 0.4, 0, [0.36, 0.28, 0.18], 0.95, { grime: 0.5 }],
  rug: ['rug', 1, 1, [0.8, 0.8, 0.8], 0.5, { grime: 0.3 }],
  // props
  books: ['books', 1.6, 1, [1, 1, 1], 0.5, { aux: 1, grime: 0.4 }],
  pages: ['pages', 0.3, 0, [0.55, 0.47, 0.34], 0.85, { grime: 0.4, bump: 0.4 }],
  paper: ['plaster', 0.8, 0, [0.58, 0.50, 0.37], 0.85, { grime: 0.3, bump: 0.2 }],
  script: ['script', 1, 1, [1, 1, 1], 0.5, {}],
  clutter: ['clutter', 3.0, 1, [0.9, 0.9, 0.9], 0.6, { macro: 0.5, grime: 0.5 }],
  chart: ['chart', 1, 1, [1, 1, 1], 0.5, { aux: 1 }],
  wax: ['plaster', 0.3, 0, [0.75, 0.66, 0.50], 0.45, { bump: 0.1, tr: 0.6 }],
  ceramic: ['plaster', 0.5, 0, [0.5, 0.5, 0.5], 0.25, { bump: 0.15, grime: 0.4 }],
  paint: ['plaster', 1.0, 0, [0.6, 0.6, 0.6], 0.6, { bump: 0.3, grime: 0.4, wear: 0.5 }],
  glassDark: ['plaster', 0.5, 5, [0.02, 0.025, 0.025], 0.08, {}],
  black: ['plaster', 0.5, 5, [0.012, 0.011, 0.01], 0.8, {}],
  // light
  glow: ['plaster', 1, 4, [0, 0, 0], 0.5, { em: [1, 1, 1], ei: 4 }],
  glowSoft: ['plaster', 1, 4, [0, 0, 0], 0.5, { em: [1, 1, 1], ei: 1.2 }],
  glowHot: ['plaster', 1, 4, [0, 0, 0], 0.5, { em: [1, 1, 1], ei: 12 }],
  sand: ['plaster', 2.5, 0, [0.30, 0.24, 0.16], 0.95, { macro: 0.4, grime: 0.4 }],
  soot: ['stone', 2.0, 0, [0.035, 0.03, 0.028], 0.9, { macro: 0.5 }],
  glazingBig: ['plaster', 0.6, 6, [0, 0, 0], 0.3, { em: [1, 1, 1], ei: 3 }],
  glazing: ['plaster', 0.25, 6, [0, 0, 0], 0.3, { em: [1, 1, 1], ei: 3 }],
};

const WORLD_SHADE = BRDF_WGSL + /* wgsl */`
fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  var c = shadeSurface(si, s);
  // Polished metal in dim interiors: give its reflection the structure and contrast of a real room.
  let gloss = s.metallic * (1.0 - smoothstep(0.4, 0.8, s.roughness));
  if (gloss > 0.02) {
    let b = enMake(s, si.V);
    let irr = ambientDiffuse(si.worldPos, si.normal, 1.0);
    let ci = clusterIndex(si.fragCoord, dot(si.worldPos - view.camPos.xyz, view.camFwd.xyz));
    let n = min(clusterCount(ci), 8u);
    var loc = vec3f(0);
    for (var i = 0u; i < n; i++) { let l = clusterLight(ci, i); loc += l.color.rgb * lightAttenuation(l, si.worldPos); }
    loc = loc / PI; loc = loc / (1.0 + loc * 2.0);
    let R = reflect(-si.V, s.normal);
    let steel = 1.0 - saturate1((si.mat.baseColor.r - si.mat.baseColor.b) * 4.0);
    if (EN_REFL < 0.9) {
      let e = enFakeEnv(R, s.roughness, vec3f(1.0), vec3f(0.18), vec3f(3.0), vec3f(1.6));
      let m = clamp(luminance(e), 0.0, 4.0);
      let k = mix(mix(0.55, 1.25, saturate1(m)), 0.20 + m * 0.9, steel);
      c *= mix(1.0, k, max(gloss, steel * s.metallic * 0.8));
      c += (irr + loc * 0.3) * enEnvB(b.f0, s.roughness, b.nv) * max(m - 1.0, 0.0) * 0.5 * gloss * s.ao;
    } else {
      let amb = irr + loc * 0.35;
      let env = enFakeEnv(R, s.roughness, amb * 0.9, amb * 0.12, (amb * 3.0 + vec3f(0.01)) * vec3f(0.85, 0.95, 1.1), loc * 1.5 + amb * 0.6);
      c += env * enEnvB(b.f0, s.roughness, b.nv) * gloss * s.ao;
    }
  }
  return vec4f(applyFog(c, si.worldPos), 1.0);
}`;

export async function createKit(ctx) {
  const tex = await bakeTextures(ctx.gpu, ctx.background);
  const hasRoomSpec = /rxRoomSpec/.test(ctx.renderer.chunks.ambient || '');
  const bindings = [{ type: 'textureArray', resource: tex.albedoView }, { type: 'textureArray', resource: tex.normalView }, { type: 'sampler', resource: ctx.gpu.samplers.repeat }];
  const surface = 'fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) { enSurface(si, s); }';
  const vertex = 'fn customVertex(v: ptr<function, VertexData>) {}';
  const world = await ctx.renderer.createShader({ name: 'ench_world', bindings, code: SURF_WGSL + `const EN_REFL: f32 = ${hasRoomSpec ? '0.55' : '1.0'};`, vertex, surface, shade: WORLD_SHADE });
  const kit = { tex, bindings, surface, vertex, world, worldShade: `const EN_REFL: f32 = ${hasRoomSpec ? '0.55' : '1.0'};\n` + WORLD_SHADE, ids: { w: {}, p: {} }, defs: DEFS };
  kit.register = (prefix, shader, table, extra = {}) => {
    for (const [name, [t, size, mode, color, rough, o]] of Object.entries(DEFS)) {
      const scale = ['carving', 'engraving', 'rug', 'script', 'chart'].includes(t) ? 1 : 1 / size;
      table[name] = ctx.materials.register(`ench_${prefix}_${name}`, {
        color, color2: o.c2 || color, roughness: rough, metallic: o.metal || 0, interior: true, shader, castShadow: false,
        sheen: o.sheen || 0, translucency: o.tr || 0, emissive: o.em, emissiveIntensity: o.ei,
        params: [TEX[t], scale, mode, o.bump ?? 1], params2: [o.wear ?? 0.3, o.grime ?? 0.4, o.macro ?? 0, o.aux ?? 0], ...extra,
      });
    }
    return table;
  };
  kit.register('w', world, kit.ids.w);
  return kit;
}
