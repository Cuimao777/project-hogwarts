// Material library for the halls. All opaque surfaces share one shader and a baked texture array.
import { L, bakeTextures, warmTextures, takeWarm } from './texgen.js';
import { createArtStore, warmArtStore, budgetFor, qualityOf, dropMips } from './texstore.js';
import { MODE, surfaceShaderDef, BUF_COUNT, ROOM_BASE, ROOM_STRIDE, LUT_BASE, LUT, EXTRA_BASE, MAX_ROOMS } from './shader.js';
import { MATS, hexLin } from './kit.js';
import { buildArt } from './art.js';

const col = (c) => (typeof c === 'string' ? hexLin(c) : c);

// name: [layer, tile metres, color, color2, rough, opts]
// opts: mode, metal, bump, val (contrast), rv (rough var), mac, wear, grime, x (params2.w), sheen, trans, spec, ds
const DEFS = {
  // stone
  stone: ['ashlar', 4.6, '#8a7f6e', '#6f665a', 0.82, { mac: 0.22, bump: 1.0 }],
  stone_warm: ['ashlar', 4.6, '#94836a', '#7a6a56', 0.82, { mac: 0.22 }],
  stone_pale: ['ashlar', 4.2, '#aaa292', '#948c7e', 0.78, { mac: 0.14 }],
  stone_grey: ['ashlar', 4.4, '#77756f', '#5f5d58', 0.85, { mac: 0.22 }],
  stone_dark: ['ashlar', 4.4, '#55534e', '#403f3b', 0.85, { mac: 0.25 }],
  stone_big: ['ashlar', 7.5, '#857b6b', '#6c6357', 0.85, { mac: 0.25 }],
  rubble: ['rubble', 3.6, '#7d7466', '#625b50', 0.9, { mac: 0.25 }],
  rubble_warm: ['rubble', 3.4, '#8a7862', '#6c5c4a', 0.9, { mac: 0.22 }],
  rubble_dark: ['rubble', 3.8, '#4c4f4a', '#363a37', 0.8, { mac: 0.3, x: 0.35 }],
  dungeon: ['ashlar', 5.5, '#4a4d49', '#363a37', 0.75, { mac: 0.3, x: 0.3 }],
  flag: ['flag', 6.0, '#7a7266', '#625c53', 0.55, { mac: 0.25, rv: 1.2 }],
  flag_hall: ['flag', 7.5, '#7d7468', '#665f56', 0.42, { mac: 0.25, rv: 1.3, bump: 0.8 }],
  flag_dark: ['flag', 5.0, '#4b4c48', '#3a3c39', 0.45, { mac: 0.25, x: 0.25 }],
  flag_warm: ['flag', 4.0, '#8a7a64', '#6f604e', 0.6, { mac: 0.2 }],
  trim: ['trim', 2.2, '#948a78', '#7f7666', 0.75, { mac: 0.15, wear: 0.8 }],
  trim_pale: ['trim', 2.2, '#b3ab9b', '#a09888', 0.7, { mac: 0.1 }],
  trim_dark: ['trim', 2.2, '#55564f', '#45463f', 0.7, { mac: 0.2 }],
  trim_warm: ['trim', 2.2, '#9c8a70', '#86755e', 0.75, { mac: 0.15 }],
  purbeck: ['marble', 2.5, '#3b3a38', '#6a665e', 0.3, { mac: 0.1 }],
  carved: ['carved', 1.2, '#948a78', '#7f7666', 0.78, { mac: 0.12 }],
  carved_dark: ['carved', 1.0, '#55564f', '#45463f', 0.7, { mac: 0.15 }],
  carved_wood: ['carved', 0.6, '#5a3c24', '#4a3020', 0.55, {}],
  carved_gold: ['carved', 0.5, [0.9, 0.66, 0.3], [0.7, 0.5, 0.22], 0.35, { mode: 'std', metal: 1, grime: 0.2 }],
  marble: ['marble', 3.0, '#c9c3b8', '#7d7a76', 0.22, { mac: 0.06, grime: 0.3 }],
  marble_statue: ['marble', 1.5, '#d2cdc4', '#a8a39c', 0.35, { grime: 0.5, val: 0.6 }],
  marble_dark: ['marble', 3.0, '#26292a', '#77776f', 0.2, {}],
  marble_green: ['marble', 2.5, '#1f2e28', '#6f8a78', 0.22, {}],
  marble_red: ['marble', 2.5, '#5a2a22', '#a08070', 0.25, {}],
  checker: ['checker', 3.2, '#a8a296', '#34322f', 0.28, { mac: 0.12 }],
  plaster: ['plaster', 4.0, '#a89c86', '#93876f', 0.92, { mac: 0.15 }],
  plaster_warm: ['plaster', 3.5, '#b09a78', '#9a8464', 0.92, { mac: 0.15 }],
  plaster_white: ['plaster', 4.0, '#bdb6a8', '#aaa394', 0.9, { mac: 0.1 }],
  brick: ['brick', 2.0, '#6a4030', '#4a3028', 0.9, { mac: 0.2 }],
  soot: ['brick', 2.0, '#1e1a17', '#141210', 0.95, { spec: 0.2 }],
  rock: ['rock', 4.0, '#5e574e', '#47423b', 0.9, { mac: 0.25 }],
  earth: ['rock', 3.0, '#6b5238', '#54402c', 0.95, { mac: 0.2, bump: 0.6 }],
  tiles: ['tiles', 1.6, '#6e3a26', '#b09060', 0.4, { mac: 0.1 }],
  // wood
  oak: ['wood', 1.6, '#6a4a2e', '#4a3220', 0.6, { mac: 0.12 }],
  oak_dark: ['wood', 1.6, '#45301f', '#2e2016', 0.55, { mac: 0.12 }],
  oak_old: ['wood', 2.0, '#54402c', '#3a2c1f', 0.7, { mac: 0.18 }],
  walnut: ['wood', 1.4, '#4e3020', '#33200f', 0.38, {}],
  mahogany: ['wood', 1.4, '#5a2a1a', '#3a1a10', 0.35, {}],
  honey: ['wood', 1.4, '#a8743c', '#86582a', 0.4, { mac: 0.08 }],
  pine: ['wood', 1.4, '#a88a62', '#8c6e4a', 0.6, {}],
  ebony: ['wood', 1.4, '#2a2420', '#1a1614', 0.35, {}],
  tabletop: ['planks', 2.4, '#6e4c30', '#4c3320', 0.42, { mac: 0.15, wear: 1.2 }],
  planks: ['planks', 1.8, '#6e5034', '#50382a', 0.62, { mac: 0.18 }],
  planks_dark: ['planks', 1.8, '#4a3524', '#33241a', 0.55, { mac: 0.18 }],
  planks_honey: ['planks', 1.6, '#a07040', '#7e5428', 0.45, { mac: 0.12 }],
  door_oak: ['planks', 2.2, '#5a4028', '#3e2c1c', 0.65, { mac: 0.2, bump: 1.5 }],
  panel: ['panel', 2.0, '#5a3c26', '#3e2a1a', 0.5, { mac: 0.1 }],
  panel_dark: ['panel', 2.0, '#3e2a1c', '#2a1c12', 0.5, { mac: 0.1 }],
  panel_honey: ['panel', 1.8, '#a8743c', '#86582a', 0.45, {}],
  parquet: ['herring', 2.4, '#7a5634', '#5a3c24', 0.4, { mac: 0.15 }],
  bark: ['bark', 0.8, '#4a3a2c', '#2e241c', 0.95, {}],
  // metal
  gold: ['metal', 0.5, [1.0, 0.74, 0.32], [0.55, 0.36, 0.14], 0.24, { mode: 'metal', x: 0.35 }],
  gold_old: ['metal', 0.8, [0.85, 0.62, 0.28], [0.35, 0.25, 0.12], 0.35, { mode: 'metal', x: 0.7 }],
  gilt: ['hammered', 0.6, [0.9, 0.66, 0.3], [0.45, 0.3, 0.13], 0.32, { mode: 'metal', x: 0.5, bump: 0.5 }],
  brass: ['metal', 0.6, [0.85, 0.64, 0.34], [0.4, 0.3, 0.16], 0.3, { mode: 'metal', x: 0.5 }],
  bronze: ['metal', 0.8, [0.55, 0.36, 0.2], [0.2, 0.17, 0.11], 0.38, { mode: 'metal', x: 0.7 }],
  copper: ['hammered', 0.4, [0.95, 0.56, 0.38], [0.45, 0.24, 0.15], 0.3, { mode: 'metal', x: 0.4, bump: 0.6 }],
  silver: ['metal', 0.5, [0.95, 0.93, 0.88], [0.4, 0.38, 0.35], 0.22, { mode: 'metal', x: 0.4 }],
  pewter: ['hammered', 0.4, [0.62, 0.62, 0.6], [0.35, 0.35, 0.34], 0.38, { mode: 'metal', x: 0.5, bump: 0.4 }],
  steel: ['metal', 0.6, [0.6, 0.6, 0.62], [0.3, 0.3, 0.3], 0.3, { mode: 'metal', x: 0.4 }],
  iron: ['hammered', 0.8, [0.16, 0.155, 0.15], [0.1, 0.06, 0.04], 0.55, { mode: 'metal', x: 0.6, metal: 0.8 }],
  // cloth (white-based ones take vertex tint)
  cloth: ['cloth', 0.35, [0.8, 0.8, 0.8], [0.68, 0.68, 0.68], 0.92, { mode: 'cloth', sheen: 0.4, spec: 0.25 }],
  velvet: ['velvet', 0.8, [0.8, 0.8, 0.8], [0.6, 0.6, 0.6], 0.85, { mode: 'cloth', sheen: 1.0, spec: 0.2, bump: 0.5 }],
  silk: ['linen', 0.6, [0.8, 0.8, 0.8], [0.72, 0.72, 0.72], 0.45, { mode: 'cloth', sheen: 0.8, spec: 0.5, bump: 0.5 }],
  linen: ['linen', 0.8, '#cfc6b4', '#bdb4a2', 0.9, { mode: 'cloth', sheen: 0.3, spec: 0.25 }],
  wool: ['knit', 0.3, [0.8, 0.8, 0.8], [0.7, 0.7, 0.7], 0.95, { mode: 'cloth', sheen: 0.4, spec: 0.2 }],
  crimson: ['velvet', 0.8, '#7a1612', '#5a0e0e', 0.85, { mode: 'cloth', sheen: 1.0, spec: 0.2, bump: 0.5 }],
  damask_red: ['damask', 1.2, '#5e1210', '#8e2a1a', 0.8, { mode: 'cloth', sheen: 0.7, spec: 0.3 }],
  damask_gold: ['damask', 1.0, '#6a1410', '#b08a40', 0.75, { mode: 'cloth', sheen: 0.6, x: 0.6 }],
  damask_green: ['damask', 1.2, '#12301f', '#2c4a36', 0.75, { mode: 'cloth', sheen: 0.7 }],
  damask_blue: ['damask', 1.2, '#16244a', '#6a5a40', 0.7, { mode: 'cloth', sheen: 0.7, x: 0.5 }],
  brocade: ['damask', 0.8, [0.5, 0.5, 0.5], [1, 0.95, 0.85], 0.7, { mode: 'cloth', sheen: 0.7, x: 0.3 }],
  tartan: ['tartan', 0.8, '#7a1a14', '#2a1a14', 0.92, { mode: 'cloth', sheen: 0.3 }],
  tartan_y: ['tartan', 0.8, '#b08a2a', '#2a2420', 0.92, { mode: 'cloth', sheen: 0.3 }],
  tartan_g: ['tartan', 0.8, '#1e4030', '#14181a', 0.92, { mode: 'cloth', sheen: 0.3 }],
  quilt: ['quilt', 1.4, '#c09a3a', '#6a4a2a', 0.92, { mode: 'cloth', sheen: 0.3 }],
  quilt2: ['quilt', 1.4, '#a8602a', '#d0b070', 0.92, { mode: 'cloth', sheen: 0.3 }],
  ticking: ['stripe', 0.6, '#c8bca0', '#8a6a30', 0.92, { mode: 'cloth', sheen: 0.3 }],
  starcloth: ['stars', 2.0, '#101a38', '#b09050', 0.9, { mode: 'cloth', sheen: 0.4, x: 0.5 }],
  fur: ['fur', 0.6, '#b8ab94', '#9a8c76', 0.95, { mode: 'cloth', sheen: 0.6 }],
  wicker: ['wicker', 0.5, '#9a7a48', '#7a5c34', 0.8, {}],
  rush: ['wicker', 1.2, '#8a7448', '#6e5a38', 0.9, { mac: 0.15 }],
  leather: ['leather', 0.7, [0.8, 0.8, 0.8], [0.55, 0.55, 0.55], 0.5, { wear: 1.0 }],
  leather_brown: ['leather', 0.7, '#5a3620', '#3a2214', 0.5, { wear: 1.2 }],
  leather_red: ['leather', 0.7, '#5e1a14', '#3e100c', 0.45, { wear: 1.2 }],
  leather_green: ['leather', 0.7, '#1c3326', '#12221a', 0.42, { wear: 1.0 }],
  leather_black: ['leather', 0.7, '#242220', '#181716', 0.45, { wear: 1.5 }],
  // misc
  paper: ['paper', 0.4, '#d8c8a4', '#bca880', 0.85, { trans: 0.2 }],
  pages: ['stripe', 0.05, '#cfc0a0', '#a89878', 0.9, { bump: 0.5 }],
  ceramic: ['organic', 0.5, [0.8, 0.8, 0.8], [0.72, 0.72, 0.72], 0.18, { val: 0.3, bump: 0.15, spec: 0.6 }],
  terracotta: ['organic', 0.5, '#9a5a3a', '#7e4a30', 0.8, { bump: 0.4 }],
  bone: ['organic', 0.4, '#b8ab90', '#8e8068', 0.55, { bump: 0.4, grime: 1 }],
  food: ['organic', 0.25, [0.85, 0.85, 0.85], [0.6, 0.55, 0.5], 0.45, { mode: 'food', bump: 0.6 }],
  crust: ['organic', 0.3, [0.9, 0.85, 0.8], [0.5, 0.38, 0.28], 0.6, { mode: 'food', bump: 1.2 }],
  gloss: ['organic', 0.3, [0.85, 0.85, 0.85], [0.7, 0.7, 0.7], 0.2, { mode: 'food', bump: 0.2, val: 0.4 }],
  matte: ['organic', 0.6, [0.8, 0.8, 0.8], [0.7, 0.7, 0.7], 0.7, { bump: 0.3, val: 0.5 }],
  paint: ['plaster', 1.0, [0.8, 0.8, 0.8], [0.72, 0.72, 0.72], 0.6, { bump: 0.3 }],
  wax: ['organic', 0.2, '#e6d8b8', '#d8c8a4', 0.4, { mode: 'wax', x: 1.6, trans: 0.5, bump: 0.2, val: 0.3, sss: true }],
  ember: ['bark', 0.5, '#1a1410', '#0e0b0a', 0.9, { mode: 'ember', x: 2.2 }],
  coal: ['rock', 0.4, '#1a1614', '#100e0c', 0.9, { mode: 'ember', x: 2.0 }],
  leaf: ['organic', 0.3, '#2c4a1c', '#5a7a2a', 0.5, { mode: 'leaf', trans: 0.5, ds: true, bump: 0.3 }],
  moss: ['fur', 0.8, '#3a4a1c', '#26321a', 0.95, {}],
  soil: ['rock', 0.5, '#2e2218', '#1e160f', 1.0, {}],
  gem: ['flat', 1, [0.9, 0.9, 0.9], [0.9, 0.9, 0.9], 0.12, { mode: 'gem', x: 0.6, spec: 1.0, metal: 0.3 }],
  ink: ['flat', 1, [0.01, 0.01, 0.015], null, 0.1, { mode: 'flat' }],
  black: ['flat', 1, [0.012, 0.011, 0.01], null, 0.9, { mode: 'flat', spec: 0.2 }],
  mirror: ['flat', 1, [0.5, 0.5, 0.5], null, 0.08, { mode: 'flat', metal: 1 }],
  // emissive
  glow: ['flat', 1, [0.1, 0.08, 0.06], null, 0.5, { mode: 'glow', em: [1, 0.62, 0.3], ei: 4, grp: 1, fl: 0.06, rim: 0.5 }],
  glow_white: ['flat', 1, [0.1, 0.1, 0.1], null, 0.5, { mode: 'glow', em: [1, 1, 1], ei: 3, grp: 1, fl: 0.03, rim: 0.6 }],
  glow_soft: ['flat', 1, [0.2, 0.18, 0.15], null, 0.5, { mode: 'glow', em: [1, 1, 1], ei: 1.2, grp: 1, fl: 0.02, rim: 0.4 }],
  glow_always: ['flat', 1, [0.1, 0.1, 0.1], null, 0.5, { mode: 'glow', em: [1, 1, 1], ei: 2, grp: 0, fl: 0.05, rim: 0.6 }],
  lampglass: ['flat', 1, [0.3, 0.25, 0.2], null, 0.3, { mode: 'glow', em: [1, 0.7, 0.4], ei: 2.2, grp: 1, fl: 0.04, rim: 0.7, trans: 0.5 }],
};
const GRAIN = new Set(['wood', 'planks', 'bark']);

export function warmMaterials(ctx) { warmTextures(ctx.gpu, budgetFor(qualityOf(ctx)).tex); warmArtStore(ctx); }

export async function createMaterials(ctx, early, artJob) {
  const { gpu, renderer, materials } = ctx;
  let quality = qualityOf(ctx);
  const { mipP, pipes, texP } = takeWarm(ctx.gpu, budgetFor(quality).tex);
  const store = createArtStore(ctx, mipP);
  const artP = buildArt(store, artJob || undefined);

  const data = new Float32Array(BUF_COUNT * 4);
  const buf = gpu.createBuffer({ label: 'halls.data', size: data.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  // placeholder volume until the hall bakes one
  const mkVol = (w, h, d, fill) => {
    const t = gpu.createTexture({ label: 'halls.vol', size: [w, h, d], dimension: '3d', format: 'rgba16float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
    gpu.device.queue.writeTexture({ texture: t }, fill, { bytesPerRow: w * 8, rowsPerImage: h }, [w, h, d]);
    return t;
  };
  const v0 = mkVol(1, 1, 1, new Uint16Array([0, 0, 0, 0x3c00])), v1 = mkVol(1, 1, 1, new Uint16Array([0x3800, 0x3c00, 0x3800, 0]));
  const smp = gpu.device.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat', maxAnisotropy: 8 });
  // shaders compile while the textures bake
  const bindings = [{ type: 'storage', resource: buf }, { type: 'textureArray', resource: null }, { type: 'textureArray', resource: null },
    { type: 'textureArray', resource: null }, { type: 'sampler', resource: smp }, { type: 'texture3d', resource: v0.createView() }, { type: 'texture3d', resource: v1.createView() }];
  const shaderP = renderer.createShader(surfaceShaderDef(bindings));
  early?.(buf, [buf, null, null, null, smp, bindings[5].resource, bindings[6].resource]);
  const [tex, art, shader] = await Promise.all([texP, artP, shaderP]);
  [tex.A, tex.B, art.view].forEach((v, i) => { bindings[i + 1].resource = v; shader.bindings[i + 1] = v; });
  shader.bindGroup = shader.makeBindGroup(shader.bindings);
  store.shader = shader;

  const ids = new Map(), defs = new Map();
  const reg = (name, d) => {
    const full = 'halls_' + name;
    const def = { interior: true, shader, castShadow: true, ...d };
    const id = materials.register(full, def);
    ids.set(name, id); defs.set(name, def);
    return id;
  };
  const make = ([layer, tile, c1, c2, rough, o = {}]) => {
    const mode = o.mode || 'std';
    const a = col(c1), b = c2 ? col(c2) : a;
    const d = {
      color: a, color2: b, roughness: rough, metallic: o.metal ?? (mode === 'metal' ? 1 : 0), bump: o.bump ?? 1, specular: o.spec ?? 0.5,
      scale: o.rv ?? 1, sheen: o.sheen ?? 0, translucency: o.trans ?? 0, doubleSided: !!o.ds,
      params: [L[layer] ?? L.organic, 1 / tile, MODE[mode], mode === 'glow' ? o.grp ?? 1 : o.val ?? 1],
      params2: mode === 'glow' ? [o.fl || 0, o.rim || 0, 0, 0] : [o.mac ?? 0, o.wear ?? 0.6, o.grime ?? 0.5, o.x ?? 0],
    };
    if (o.em) { d.emissive = o.em; d.emissiveIntensity = o.ei; }
    if (o.tri) d.triplanar = true;
    if (o.sss) d.subsurface = true;
    return d;
  };
  for (const [n, d] of Object.entries(DEFS)) { reg(n, make(d)); if (GRAIN.has(d[0])) MATS.grain.add(n); }
  // artwork materials: art:<name>
  for (const [n, a] of Object.entries(art.index)) {
    const kind = { cloth: 0, paint: 1, paper: 2, rug: 3 }[a.kind || 'cloth'];
    reg('art_' + n, {
      color: a.tint || [1, 1, 1], roughness: a.rough ?? [0.85, 0.45, 0.85, 0.95][kind], bump: [0.6, 0.25, 0.3, 0.8][kind], specular: kind === 1 ? 0.5 : 0.3,
      sheen: kind === 0 ? 0.5 : kind === 3 ? 0.3 : 0, translucency: a.trans ?? 0,
      params: [a.layer, 1 / (a.size || 2), MODE.art, kind], params2: [a.metal ?? 0, a.glow ?? 0, a.glowGroup ?? 0, a.self ?? 0],
    });
  }
  // engine-shaded extras
  const glassId = materials.register('halls_glass', { color: [0.02, 0.02, 0.02], opacity: 0.12, roughness: 0.05, specular: 1, renderClass: 'transparent', interior: true, doubleSided: false });
  ids.set('glass', glassId);
  ids.set('sky', materials.id('enchanted_ceiling'));

  MATS.resolve = (n) => {
    if (typeof n === 'number') return n;
    let id = ids.get(n);
    if (id === undefined) {
      console.warn('[halls] unknown material', n); id = ids.get('matte'); ids.set(n, id);
    }
    return id;
  };

  let nRooms = 1;
  const api = {
    shader, ids, data, buf, art, tex, smp, store, vol: [bindings[5].resource, bindings[6].resource],
    get quality() { return quality; },
    /** Other shaders that sample the shared arrays register here so that they follow preset changes. */
    followers: [], onQuality: [],
    setQuality(level) {
      if (!level || level === quality) return Promise.all([resizing, store.setDrop(budgetFor(quality).art)]);
      quality = level;
      const B = budgetFor(level);
      resizing = resizing.then(() => resize(budgetFor(quality).tex)).catch((e) => console.warn('[halls] texture resize failed', e));
      return Promise.all([resizing, store.setDrop(B.art), ...api.onQuality.map((f) => f(B))]);
    },
    nameOf: (id) => { if (!api._rev || api._revN !== ids.size) { api._rev = new Map([...ids].map(([n, i]) => [i, n])); api._revN = ids.size; } return api._rev.get(id); },
    id: (n) => MATS.resolve(n),
    /** derive a custom material */
    define(name, layer, tile, c1, c2, rough, o) { if (GRAIN.has(layer)) MATS.grain.add(name); return reg(name, make([layer, tile, c1, c2, rough, o])); },
    variant(name, base, patch) { if (MATS.grain.has(base)) MATS.grain.add(name); return reg(name, { ...defs.get(base), ...patch }); },
    def: (n) => defs.get(n),
    G(i, x, y = 0, z = 0, w = 0) { const o = i * 4; if (Array.isArray(x)) { data[o] = x[0]; data[o + 1] = x[1]; data[o + 2] = x[2]; data[o + 3] = y; } else { data[o] = x; data[o + 1] = y; data[o + 2] = z; data[o + 3] = w; } },
    X(i, x, y = 0, z = 0, w = 0) { api.G(EXTRA_BASE + i, x, y, z, w); },
    allocRoom(groupId) { const r = Math.min(nRooms++, MAX_ROOMS - 1); if (groupId < LUT) data[LUT_BASE * 4 + groupId] = r; return r; },
    mapGroup(groupId, r) { if (groupId < LUT) data[LUT_BASE * 4 + groupId] = r; },
    R(r, i, x, y = 0, z = 0, w = 0) { api.G(ROOM_BASE + r * ROOM_STRIDE + i, x, y, z, w); },
    setVolume(w, h, d, a, b) {
      const A = mkVol(w, h, d, a), B = mkVol(w, h, d, b);
      shader.setBinding?.(5, A.createView()); shader.setBinding?.(6, B.createView());
      api.vol = [A.createView(), B.createView()];
    },
    flush(all = false) { gpu.write(buf, data, 0, all ? data.byteLength : LUT_BASE * 16); },
    flushExtra() { gpu.write(buf, data.subarray(EXTRA_BASE * 4), EXTRA_BASE * 16); },
  };
  const rebind = (i, v) => { shader.bindings[i] = v; for (const f of api.followers) if (f.bindings) f.bindings[i] = v; };
  const commit = () => {
    shader.bindGroup = shader.makeBindGroup(shader.bindings);
    for (const f of api.followers) if (f.bindings && f.makeBindGroup) f.bindGroup = f.makeBindGroup(f.bindings);
    store.rebindAll();
  };
  art.arr.onChange = (v) => { rebind(3, v); commit(); };
  let resizing = Promise.resolve();
  const resize = async (size) => {
    const cur = api.tex;
    if (size === cur.size || !shader.makeBindGroup) return;
    let next;
    if (size < cur.size) {
      const k = Math.log2(cur.size / size), [A, B] = cur.textures.map((t, i) => dropMips(gpu, t, i ? 'halls.texB' : 'halls.texA', cur.size, cur.layers, k));
      next = { ...cur, size, textures: [A, B], A: A.createView({ dimension: '2d-array' }), B: B.createView({ dimension: '2d-array' }) };
    } else next = await bakeTextures(gpu, size, pipes);
    api.tex = next;
    rebind(1, next.A); rebind(2, next.B); commit();
    for (const t of cur.textures) t.destroy();
  };
  // default room 0
  api.R(0, 0, 0, 0, 0, 0); api.R(0, 1, 1e4, 1e4, 1e4, 0); api.R(0, 2, 0.03, 0.028, 0.025, 1); api.R(0, 3, 0.02, 0.018, 0.015, 1);
  api.R(0, 4, 1, 0.6, 0.3, 0.3); api.R(0, 5, 0.1, 0.12, 0.15, 1); api.R(0, 6, 0, 1, 0, 0); api.R(0, 7, 1, 0, 6, 0);
  api.G(6, 1, 1, 0.55, 1);
  api.G(9, 1, 1, 1, 1);
  api.G(14, 1, 1, 0, 0);
  api.G(10, 2, 0, 0, 0);
  api.G(11, 0.25, 0.75, 0.55, 1);
  return api;
}

/** float -> half bits */
const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
export function half(v) {
  f32[0] = v; const x = u32[0];
  const s = (x >>> 16) & 0x8000; let e = ((x >>> 23) & 0xff) - 112; const m = x & 0x7fffff;
  if (e <= 0) return s; if (e >= 31) return s | 0x7bff;
  return s | (e << 10) | (m >>> 13);
}
