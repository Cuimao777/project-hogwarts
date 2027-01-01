// Material table + registry.
import { GrowBuffer } from './gpu.js';
import { toLinear } from './math.js';
import { reportWarning } from './errors.js';

export const PATTERNS = { flat: 0, noise: 1, ashlar: 2, rubble: 3, roof: 4, wood: 5, rock: 6, cloth: 7, marble: 8, foliage: 9, stainedGlass: 10, window: 11, cobble: 12, bark: 13 };
export const MAT_FLAGS = { unlit: 1, interior: 2, triplanar: 4, groupEmissive: 8, foliage: 16, nightOnly: 32, vertexColor: 64, noFog: 128, doubleSided: 256, skyPortal: 512, flicker: 1024, subsurface: 4096 };
/** Render classes. Each maps to a pipeline variant. */
export const RENDER_CLASSES = { opaque: 0, cutout: 1, transparent: 2, additive: 3, water: 4, portal: 5, skywindow: 6 };

const PATTERN_DEFAULTS = {
  noise: [1, 0.15, 0, 0], ashlar: [0.9, 0.42, 0.35, 0.6], rubble: [0.6, 0.32, 0.45, 0.6], roof: [0.32, 0.24, 0.4, 0],
  wood: [0.18, 0, 0, 0], cloth: [0.6, 0, 0, 0], marble: [0, 0.5, 0, 0], cobble: [3.5, 0, 0, 0],
  stainedGlass: [0.5, 0.05, 0.04, 0],
};

export const MATERIAL_STRIDE = 36; // floats

export class MaterialLibrary {
  constructor(gpu) {
    this.gpu = gpu;
    this.buf = new GrowBuffer(gpu, 'materials', MATERIAL_STRIDE, 256);
    this.list = [];
    this.byName = new Map();
    this.functions = []; // {name, code, id, owner}
    this.onFunctionsChanged = null;
    this.validateFunction = null;
    registerDefaults(this);
  }

  /**
   * Register (or replace) a material. Returns its numeric id.
   * def: { base?, color, color2, opacity, scale, roughness, metallic, bump, specular, emissive, emissiveIntensity,
   *        pattern, params, params2, wet, snow, season, moss, translucency, sheen, alphaCutoff, ior,
   *        renderClass, doubleSided, castShadow, flags:[...] | interior, unlit, triplanar, groupEmissive, nightOnly, flicker, noFog, subsurface (thick scattering for skin/wax; translucency sets its strength),
   *        fn (custom function name), shader (custom shader object) }
   */
  register(name, def = {}) {
    let base = {};
    if (def.base) { const b = this.byName.get(def.base); if (b) base = b.def; else reportWarning('materials', `unknown base material '${def.base}'`); }
    const d = { ...base, ...def };
    delete d.base;
    let m = this.byName.get(name);
    if (!m) {
      m = { id: this.list.length, name, owner: this.gpu?.owner || 'engine' };
      if (m.id > 65535) throw new Error('Too many materials');
      this.list.push(m); this.byName.set(name, m);
      this.buf.ensure(m.id + 1);
    }
    m.def = d;
    this._write(m);
    return m.id;
  }
  update(name, patch) {
    const m = this.get(name); if (!m) return;
    Object.assign(m.def, patch); this._write(m); return m.id;
  }
  get(nameOrId) { return typeof nameOrId === 'number' ? this.list[nameOrId] : this.byName.get(nameOrId); }
  has(name) { return this.byName.has(name); }
  id(nameOrId) {
    if (typeof nameOrId === 'number') return nameOrId;
    const m = this.byName.get(nameOrId);
    if (m) return m.id;
    reportWarning('materials', `unknown material '${nameOrId}', using default`);
    this.byName.set(nameOrId, this.list[0]);
    return 0;
  }
  names() { return this.list.map((m) => m.name); }

  _write(m) {
    const d = m.def;
    const c = toLinear(d.color ?? [0.5, 0.5, 0.5]);
    const c2 = d.color2 !== undefined ? toLinear(d.color2) : c.map((v) => v * 0.7);
    const e = d.emissive !== undefined ? toLinear(d.emissive) : [0, 0, 0];
    const pattern = d.pattern || 'flat';
    let flags = 0;
    for (const k of Object.keys(MAT_FLAGS)) if (d[k]) flags |= MAT_FLAGS[k];
    for (const k of d.flags || []) flags |= MAT_FLAGS[k] || 0;
    if (pattern === 'foliage') flags |= MAT_FLAGS.foliage;
    let rc = d.renderClass || 'opaque';
    if (d.skyPortal) rc = 'skywindow';
    if (!(rc in RENDER_CLASSES)) { reportWarning('materials', `unknown renderClass '${rc}'`); rc = 'opaque'; }
    m.renderClass = rc;
    m.doubleSided = !!d.doubleSided || !!(flags & MAT_FLAGS.doubleSided);
    m.castShadow = d.castShadow ?? (rc === 'opaque' || rc === 'cutout' || rc === 'skywindow');
    m.shader = d.shader || null;
    m.classKey = `${rc}|${m.doubleSided ? 1 : 0}|${m.castShadow ? 1 : 0}|${m.shader ? m.shader.id : 0}`;
    const interior = !!(flags & MAT_FLAGS.interior);
    const fn = d.fn ? this.functions.find((f) => f.name === d.fn) : null;
    if (d.fn && !fn) reportWarning('materials', `unknown material function '${d.fn}'`);
    const params = d.params || PATTERN_DEFAULTS[pattern] || [0, 0, 0, 0];
    const p2 = d.params2 || (pattern === 'stainedGlass' ? [0.05, 0.3, 0.1, 0] : [0, 0, 0, 0]);
    const o = m.id * MATERIAL_STRIDE, f = this.buf.f32, u = this.buf.u32;
    f.set([c[0], c[1], c[2], d.opacity ?? 1], o);
    f.set([c2[0], c2[1], c2[2], d.scale ?? 1], o + 4);
    f.set([e[0], e[1], e[2], d.emissiveIntensity ?? (d.emissive !== undefined ? 1 : 0)], o + 8);
    f.set([d.roughness ?? 0.7, d.metallic ?? 0, d.bump ?? 1, d.specular ?? 0.5], o + 12);
    f.set([d.wet ?? (interior ? 0 : 1), d.snow ?? (interior ? 0 : 1), d.season ?? (pattern === 'foliage' ? 1 : 0), d.moss ?? 0], o + 16);
    f.set([d.translucency ?? 0, d.sheen ?? 0, d.alphaCutoff ?? 0.5, d.ior ?? 1.5], o + 20);
    f.set([params[0] ?? 0, params[1] ?? 0, params[2] ?? 0, params[3] ?? 0], o + 24);
    f.set([p2[0] ?? 0, p2[1] ?? 0, p2[2] ?? 0, p2[3] ?? 0], o + 28);
    u[o + 32] = PATTERNS[pattern] ?? 0; u[o + 33] = flags; u[o + 34] = fn && fn.ok !== false ? fn.id : 0; u[o + 35] = d.userId ?? 0;
    this.buf.markDirty(m.id);
  }

  /**
   * Register a custom WGSL material function usable inside merged meshes.
   * `body` is WGSL statements with `si: SurfaceInput` and `s: ptr<function, Surface>` in scope.
   * `helpers` optional top-level WGSL (prefix names to avoid clashes).
   * Resolves to true if it compiled. On failure the function is disabled and an error reported.
   */
  async registerFunction(name, body, helpers = '') {
    if (!/^[A-Za-z_]\w*$/.test(name)) throw new Error('Material function name must be an identifier');
    let fn = this.functions.find((f) => f.name === name);
    if (!fn) { fn = { name, id: this.functions.length + 1 }; this.functions.push(fn); }
    Object.assign(fn, { body, helpers, ok: true, owner: this.gpu?.owner || 'engine' });
    if (this.validateFunction) fn.ok = await this.validateFunction(fn);
    for (const m of this.list) if (m.def.fn === name) this._write(m);
    this.onFunctionsChanged?.();
    return fn.ok;
  }

  functionsWGSL(list = this.functions) {
    const ok = list.filter((f) => f.ok !== false);
    let src = ok.map((f) => `${f.helpers || ''}\nfn matfn_${f.name}(si: SurfaceInput, s: ptr<function, Surface>) {\n${f.body}\n}\n`).join('\n');
    src += `fn evalMaterial(si: SurfaceInput, s: ptr<function, Surface>) {\n  evalPattern(si, s);\n`;
    if (ok.length) src += `  switch (si.mat.ids.z) {\n${ok.map((f) => `    case ${f.id}u: { matfn_${f.name}(si, s); }`).join('\n')}\n    default: {}\n  }\n`;
    return src + '}\n';
  }
  flush() { this.buf.flush(); }
}

function registerDefaults(L) {
  const R = (n, d) => L.register(n, d);
  R('default', { color: [0.5, 0.5, 0.5], roughness: 0.8 });
  // --- stone ---
  R('stone', { pattern: 'ashlar', color: '#8a8478', color2: '#6b665e', roughness: 0.85, moss: 0.25 });
  R('stone_warm', { pattern: 'ashlar', color: '#9a8a72', color2: '#75685a', roughness: 0.85, moss: 0.2 });
  R('stone_dark', { pattern: 'ashlar', color: '#5e5c5a', color2: '#45443f', roughness: 0.85, moss: 0.3 });
  R('stone_light', { pattern: 'ashlar', color: '#aaa294', color2: '#8c8578', roughness: 0.8, moss: 0.12, params: [1.1, 0.5, 0.22, 0.5] });
  R('stone_cold', { pattern: 'ashlar', color: '#7a7f84', color2: '#5c6066', roughness: 0.82, moss: 0.2 });
  R('stone_rubble', { pattern: 'rubble', color: '#7d766a', color2: '#5a554d', roughness: 0.9, moss: 0.4, bump: 1.3 });
  R('stone_mossy', { pattern: 'rubble', color: '#6f6d60', color2: '#55564a', roughness: 0.9, moss: 1.0, bump: 1.3 });
  R('stone_trim', { pattern: 'noise', color: '#9b9486', color2: '#7f786c', roughness: 0.75, bump: 0.4, moss: 0.15 });
  R('stone_floor', { pattern: 'ashlar', color: '#77716a', color2: '#5d5852', roughness: 0.6, params: [1.2, 0.8, 0.3, 0], interior: true });
  R('stone_interior', { pattern: 'ashlar', color: '#8c8272', color2: '#6e665a', roughness: 0.85, interior: true, params: [0.9, 0.42, 0.3, 0] });
  R('sandstone', { pattern: 'ashlar', color: '#a58a6a', color2: '#8a6f55', roughness: 0.88 });
  R('brick', { pattern: 'ashlar', color: '#7a4a3a', color2: '#5e3a30', roughness: 0.9, params: [0.24, 0.08, 0.4, 0.4] });
  R('plaster', { pattern: 'noise', color: '#b8ad98', color2: '#9a8f7c', roughness: 0.9, bump: 0.5 });
  R('marble', { pattern: 'marble', color: '#cfcac0', color2: '#8a8580', roughness: 0.25, interior: true });
  R('marble_dark', { pattern: 'marble', color: '#2c2e30', color2: '#6a6c6a', roughness: 0.2, interior: true });
  R('cobble', { pattern: 'cobble', color: '#77726a', color2: '#5a5650', roughness: 0.8, moss: 0.15 });
  R('flagstone', { pattern: 'rubble', color: '#7c776e', color2: '#625e57', roughness: 0.8, params: [1.1, 0.8, 0.3, 0], moss: 0.12 });
  // --- roofs ---
  R('slate', { pattern: 'roof', color: '#3e444c', color2: '#2e3238', roughness: 0.55, moss: 0.15 });
  R('slate_blue', { pattern: 'roof', color: '#3a4654', color2: '#2c343e', roughness: 0.5, moss: 0.1 });
  R('slate_green', { pattern: 'roof', color: '#46504a', color2: '#363d39', roughness: 0.6, moss: 0.3 });
  R('roof_tile', { pattern: 'roof', color: '#5e4034', color2: '#4a352e', roughness: 0.75, moss: 0.3, params: [0.25, 0.2, 0.4, 0] });
  R('roof_lead', { pattern: 'roof', color: '#5d6266', color2: '#4c5054', roughness: 0.5, metallic: 0.3, params: [0.6, 2.5, 0.15, 0] });
  R('copper_roof', { pattern: 'roof', color: '#56685f', color2: '#46554f', roughness: 0.6, metallic: 0.15, params: [0.5, 1.8, 0.2, 0] });
  R('thatch', { pattern: 'roof', color: '#7a6644', color2: '#5a4a32', roughness: 0.95, params: [0.08, 0.5, 0.5, 0], moss: 0.4 });
  R('shingle', { pattern: 'roof', color: '#5a4c40', color2: '#463c34', roughness: 0.85, moss: 0.4 });
  // --- wood ---
  R('wood', { pattern: 'wood', color: '#6b4a30', color2: '#4a3220', roughness: 0.7 });
  R('wood_dark', { pattern: 'wood', color: '#3e2a1c', color2: '#2a1c13', roughness: 0.6 });
  R('wood_oak', { pattern: 'wood', color: '#5c4128', color2: '#3f2c1b', roughness: 0.65, params: [0.25, 0, 0, 0] });
  R('wood_light', { pattern: 'wood', color: '#a07a50', color2: '#80603c', roughness: 0.6 });
  R('wood_honey', { pattern: 'wood', color: '#a8743a', color2: '#86582a', roughness: 0.45, interior: true });
  R('wood_weathered', { pattern: 'wood', color: '#6e665c', color2: '#4f4942', roughness: 0.85, moss: 0.2 });
  R('wood_polished', { pattern: 'wood', color: '#4e2e1a', color2: '#35200f', roughness: 0.3, interior: true, params: [0, 0, 0, 0] });
  R('bark', { pattern: 'bark', color: '#5a4c40', color2: '#2e2620', roughness: 0.95, moss: 0.3 });
  // --- metal ---
  R('iron', { pattern: 'noise', color: '#3a3a3c', color2: '#4a3a30', roughness: 0.55, metallic: 0.9, params: [0.6, 0.3, 0, 0], bump: 0.3 });
  R('steel', { pattern: 'noise', color: '#a8acb0', color2: '#8a8e92', roughness: 0.3, metallic: 1, params: [0.5, 0.15, 0, 0], bump: 0 });
  R('gold', { pattern: 'noise', color: [1.0, 0.77, 0.34], color2: [0.85, 0.6, 0.25], roughness: 0.25, metallic: 1, params: [0.5, 0.1, 0, 0], bump: 0 });
  R('brass', { pattern: 'noise', color: [0.85, 0.65, 0.35], color2: [0.6, 0.45, 0.22], roughness: 0.35, metallic: 1, params: [0.7, 0.2, 0, 0], bump: 0 });
  R('bronze', { pattern: 'noise', color: [0.6, 0.42, 0.25], color2: [0.35, 0.3, 0.2], roughness: 0.4, metallic: 1, params: [0.7, 0.2, 0, 0], bump: 0.1 });
  R('copper', { pattern: 'noise', color: [0.95, 0.6, 0.5], color2: [0.7, 0.42, 0.32], roughness: 0.3, metallic: 1, params: [0.5, 0.15, 0, 0], bump: 0 });
  R('silver', { pattern: 'noise', color: [0.95, 0.93, 0.88], color2: [0.8, 0.79, 0.76], roughness: 0.2, metallic: 1, params: [0.5, 0.1, 0, 0], bump: 0 });
  R('pewter', { color: [0.6, 0.6, 0.62], roughness: 0.4, metallic: 1 });
  // --- cloth ---
  const cloth = (n, c, c2) => R(n, { pattern: 'cloth', color: c, color2: c2, roughness: 0.95, sheen: 0.5, specular: 0.3, doubleSided: true, snow: 0.3 });
  cloth('cloth', '#8a8070', '#6a6256'); cloth('cloth_white', '#d8d2c4', '#b8b2a4'); cloth('cloth_black', '#1e1d20', '#2a282c');
  cloth('cloth_red', '#7a1414', '#5a0e10'); cloth('cloth_gold', '#b08a2a', '#8a6a20'); cloth('cloth_green', '#1a4a2e', '#123622');
  cloth('cloth_blue', '#1c2e5a', '#142244'); cloth('cloth_yellow', '#c09a28', '#9a7a20'); cloth('cloth_silver', '#9a9ea4', '#7a7e84');
  R('banner', { pattern: 'cloth', color: [1, 1, 1], color2: [0.8, 0.8, 0.8], roughness: 0.95, sheen: 0.4, doubleSided: true, translucency: 0.3, snow: 0 });
  R('leather', { pattern: 'noise', color: '#4a2e1e', color2: '#3a2418', roughness: 0.5, params: [1, 0.2, 0, 0], bump: 0.3, scale: 0.3 });
  R('parchment', { pattern: 'noise', color: '#d8c8a0', color2: '#c0ac80', roughness: 0.8, bump: 0.1, scale: 0.2, interior: true });
  R('wax', { color: '#e8dcc0', roughness: 0.45, translucency: 0.5, interior: true, subsurface: true });
  // --- glass & emissive ---
  R('glass', { color: [0.02, 0.025, 0.03], opacity: 0.18, roughness: 0.05, specular: 0.5, renderClass: 'transparent', doubleSided: true, snow: 0, wet: 0.3 });
  R('glass_dark', { color: [0.02, 0.022, 0.025], roughness: 0.08 });
  R('window', { pattern: 'window', color: [0.02, 0.022, 0.028], roughness: 0.12, emissive: [1.0, 0.42, 0.12], emissiveIntensity: 1.6, groupEmissive: true, nightOnly: true, snow: 0.2 });
  R('window_cold', { base: 'window', emissive: [0.5, 0.7, 1.0], emissiveIntensity: 1.2 });
  R('stained_glass', { pattern: 'stainedGlass', color: [0.08, 0.15, 0.6], color2: [0.7, 0.45, 0.06], params: [0.6, 0.05, 0.04, 0], params2: [0.06, 0.35, 0.12, 0], roughness: 0.15, emissive: [1, 1, 1], emissiveIntensity: 1.5, groupEmissive: true, doubleSided: true, snow: 0 });
  R('emissive', { color: [0, 0, 0], emissive: [1, 1, 1], emissiveIntensity: 4, unlit: true, snow: 0, wet: 0 });
  R('emissive_warm', { color: [0.1, 0.05, 0.02], emissive: [1.0, 0.6, 0.25], emissiveIntensity: 6, snow: 0, wet: 0 });
  R('flame', { color: [0, 0, 0], emissive: [1.0, 0.55, 0.18], emissiveIntensity: 12, unlit: true, flicker: true, castShadow: false, snow: 0, wet: 0 });
  R('ember', { color: [0.05, 0.02, 0.01], emissive: [1.0, 0.3, 0.05], emissiveIntensity: 5, flicker: true, interior: true });
  R('glow_additive', { color: [0, 0, 0], emissive: [1.0, 0.8, 0.5], emissiveIntensity: 2, unlit: true, renderClass: 'additive', doubleSided: true });
  R('enchanted_ceiling', { color: [1, 1, 1], renderClass: 'skywindow', skyPortal: true, interior: true });
  R('portal', { color: [1, 1, 1], renderClass: 'portal', castShadow: false });
  // --- nature ---
  R('rock', { pattern: 'rock', color: '#6a665f', color2: '#4a4743', roughness: 0.88, moss: 0.35 });
  R('rock_dark', { pattern: 'rock', color: '#4c4a48', color2: '#353433', roughness: 0.85, moss: 0.3 });
  R('ground', { pattern: 'noise', color: '#4a4030', color2: '#3a3226', roughness: 0.95, triplanar: true, scale: 2 });
  R('grass', { pattern: 'foliage', color: '#4a5a2a', color2: '#5e6a30', roughness: 0.9, bump: 0.3 });
  R('dirt', { pattern: 'noise', color: '#5a4a38', color2: '#46392b', roughness: 0.95, triplanar: true });
  R('foliage', { pattern: 'foliage', color: '#2f4a1e', color2: '#4a5e24', roughness: 0.7, translucency: 0.5, doubleSided: true, bump: 0.6 });
  R('foliage_pine', { pattern: 'foliage', color: '#1e3020', color2: '#2a3e26', roughness: 0.8, translucency: 0.25, season: 0.15, bump: 0.6 });
  R('ivy', { pattern: 'foliage', color: '#263e1a', color2: '#3a5222', roughness: 0.6, translucency: 0.3, season: 0.5, doubleSided: true, scale: 0.3 });
  R('snow', { pattern: 'noise', color: [0.85, 0.88, 0.92], color2: [0.78, 0.82, 0.88], roughness: 0.6, bump: 0.4, snow: 0, wet: 0 });
  R('ice', { color: [0.6, 0.75, 0.85], roughness: 0.1, opacity: 0.6, renderClass: 'transparent', snow: 0, wet: 0 });
  // --- characters ---
  R('skin', { color: '#c89878', roughness: 0.5, translucency: 0.3, specular: 0.4, snow: 0, wet: 0.3, subsurface: true });
  R('hair', { color: '#2a1e16', roughness: 0.45, sheen: 0.3, snow: 0.1 });
  R('feather', { pattern: 'noise', color: '#8a7458', color2: '#5a4a3a', roughness: 0.8, sheen: 0.4, scale: 0.1, snow: 0.1 });
  R('fur', { pattern: 'noise', color: '#6a5040', color2: '#4a3828', roughness: 0.9, sheen: 0.6, scale: 0.1, snow: 0.1 });
  R('vertex_color', { color: [1, 1, 1], roughness: 0.7 });
}
