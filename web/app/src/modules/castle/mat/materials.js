// Castle material library, shared GPU data tables and the facade weathering atlas.
import { setResolvers } from '../core/geo.js';
import { LAYOUT_NAMES, getLayout } from './layout.js';
import { KIND, COMMON, HDR, WIN_STRIDE, FAC_STRIDE } from './shaderCommon.js';
import { VOL } from '../core/volume.js';

const LI = (n) => LAYOUT_NAMES.indexOf(n);
const K = KIND;

// Scottish building stones (linear albedo): dark whinstone, buff and red sandstone, honey limestone, grey granite.
// emissive.r (non-harl) = per-stone hue spread.
const stone = (layout, c1, c2, o = {}) => ({ userId: o.kind || K.masonry, color: c1, color2: c2, scale: o.scale || 1, roughness: o.rough ?? 0.86, bump: o.bump ?? 1, specular: 0.35,
  params: [LI(layout), 0, o.vary ?? 0.34, o.weather ?? 1], params2: [o.lichen ?? 0.5, o.moss ?? 0.35, o.streak ?? 0.9, o.age ?? 0.5], ior: o.mortar ?? 0.5, emissive: o.harl || [o.hue ?? 0.14, o.fix ?? 1, 0], emissiveIntensity: 0 });
const trim = (c1, c2, o = {}) => ({ userId: K.trim, color: c1, color2: c2, roughness: o.rough ?? 0.82, bump: o.bump ?? 1, specular: 0.35, params: [o.joint ?? 1.2, o.rows ?? 0, o.vary ?? 0.16, o.weather ?? 0.9], params2: [o.lichen ?? 0.5, o.moss ?? 0.3, o.streak ?? 0.7, 0] });
const slate = (layout, c1, c2, o = {}) => ({ userId: K.slate, color: c1, color2: c2, scale: o.scale || 1.25, roughness: o.rough ?? 0.84, bump: 1.3, specular: 0.22, params: [LI(layout), 0, o.vary ?? 0.5, o.weather ?? 0.9], params2: [o.lichen ?? 0.35, o.moss ?? 0.35, 0.3, o.band || 0] });
const sheet = (layout, c1, c2, o = {}) => ({ userId: K.sheet, color: c1, color2: c2, scale: o.scale || 1, roughness: o.rough ?? 0.6, metallic: o.metal ?? 0.3, params: [LI(layout), 0, o.vary ?? 0.4, 1] });
const wood = (c1, c2, o = {}) => ({ userId: K.wood, color: c1, color2: c2, scale: o.scale || 1, roughness: o.rough ?? 0.85, params: [LI('planks'), o.horiz ? 1 : 0, 0.3, 0.6], params2: [0.1, o.moss ?? 0.15, 0.3, 0] });
const metal = (c1, c2, o = {}) => ({ userId: K.metal, color: c1, color2: c2, roughness: o.rough ?? 0.45, metallic: o.metal ?? 1, bump: o.bump ?? 0.6, params: [o.patina ?? 0.4, o.keep ?? 0.3, 0, 0], snow: 0.6 });
const lamp = (e, i, o = {}) => ({ userId: K.lamp, color: o.color || [0.05, 0.04, 0.03], emissive: e, emissiveIntensity: i, roughness: 0.4, params: [o.flicker ?? 0.15, o.day ?? 0.004, 0, 0], snow: 0, wet: 0 });

export const MATS = {
  // --- walling by era ---
  founders: stone('cyclopean', [0.118, 0.110, 0.100], [0.072, 0.070, 0.068], { scale: 0.62, vary: 0.42, moss: 0.6, age: 1, lichen: 0.8, rough: 0.9, mortar: 0.55, hue: 0.16 }),       // dark whinstone
  romanesque: stone('norman', [0.262, 0.190, 0.122], [0.185, 0.138, 0.096], { scale: 1.15, vary: 0.38, moss: 0.45, age: 0.8, mortar: 0.6, hue: 0.2 }),                            // warm buff sandstone
  earlyEnglish: stone('ashlar', [0.245, 0.218, 0.176], [0.170, 0.156, 0.132], { vary: 0.3, moss: 0.36, age: 0.6, hue: 0.12 }),                                                    // grey-buff freestone
  decorated: stone('ashlar', [0.320, 0.245, 0.150], [0.230, 0.180, 0.116], { scale: 1.1, vary: 0.28, moss: 0.3, age: 0.5, hue: 0.14 }),                                           // honey limestone
  perpendicular: stone('ashlar', [0.300, 0.280, 0.240], [0.215, 0.204, 0.182], { scale: 1.25, vary: 0.24, moss: 0.28, age: 0.35, bump: 0.9, hue: 0.08 }),                         // pale limestone
  towerhouse: stone('snecked', [0.150, 0.150, 0.150], [0.098, 0.100, 0.104], { vary: 0.42, moss: 0.4, age: 0.55, mortar: 0.75, hue: 0.1 }),                                       // grey granite
  harl: stone('rubble', [0.170, 0.150, 0.130], [0.120, 0.110, 0.100], { kind: K.harl, vary: 0.36, moss: 0.35, age: 0.6, mortar: 0.7, harl: [0.22, 0.270, 0.190] }),
  baronial: stone('snecked', [0.255, 0.158, 0.120], [0.180, 0.118, 0.096], { scale: 1.1, vary: 0.36, moss: 0.28, age: 0.3, mortar: 0.55, hue: 0.16 }),                            // red sandstone
  rubble: stone('rubble', [0.200, 0.170, 0.134], [0.132, 0.120, 0.104], { vary: 0.52, moss: 0.55, age: 0.8, mortar: 0.95, bump: 1.0, hue: 0.28 }),
  granite: stone('ashlar', [0.168, 0.170, 0.172], [0.118, 0.122, 0.128], { scale: 1.15, vary: 0.3, moss: 0.35, age: 0.5, hue: 0.06 }),
  whin: stone('snecked', [0.112, 0.108, 0.104], [0.074, 0.074, 0.076], { scale: 1.1, vary: 0.44, moss: 0.5, age: 0.8, mortar: 0.85, hue: 0.12 }),
  sand: stone('snecked', [0.275, 0.210, 0.140], [0.200, 0.155, 0.110], { vary: 0.38, moss: 0.35, age: 0.55, mortar: 0.6, hue: 0.2 }),
  footing: stone('cyclopean', [0.140, 0.126, 0.108], [0.084, 0.078, 0.072], { vary: 0.46, moss: 0.7, age: 1, lichen: 0.85, rough: 0.92, streak: 1.3, hue: 0.16 }),
  footing2: stone('rubble', [0.140, 0.128, 0.112], [0.092, 0.088, 0.082], { scale: 1.5, vary: 0.44, moss: 0.65, age: 1, lichen: 0.85, rough: 0.92, hue: 0.18, mortar: 0.6 }),
  repair: stone('ashlar', [0.270, 0.250, 0.215], [0.225, 0.210, 0.185], { scale: 0.9, vary: 0.15, moss: 0.1, age: 0, weather: 0.5, lichen: 0.1 }),
  infill: stone('rubble', [0.215, 0.180, 0.140], [0.165, 0.140, 0.115], { scale: 0.8, vary: 0.36, moss: 0.3, age: 0.3, mortar: 0.8, hue: 0.2 }),
  // --- dressings ---
  trim: trim([0.235, 0.220, 0.196], [0.175, 0.166, 0.152]),
  trim_dark: trim([0.165, 0.156, 0.144], [0.118, 0.114, 0.108], { moss: 0.5 }),
  trim_warm: trim([0.285, 0.245, 0.190], [0.215, 0.188, 0.150]),
  trim_pale: trim([0.290, 0.280, 0.258], [0.220, 0.214, 0.200], { moss: 0.25 }),
  trim_red: trim([0.270, 0.180, 0.140], [0.205, 0.140, 0.112]),
  carved: trim([0.240, 0.226, 0.202], [0.185, 0.176, 0.160], { joint: 0, moss: 0.4, lichen: 0.6 }),
  shaft: trim([0.085, 0.088, 0.085], [0.065, 0.068, 0.066], { joint: 0, rough: 0.5, moss: 0.1 }),
  // --- paving ---
  flags: stone('flags', [0.190, 0.180, 0.164], [0.135, 0.130, 0.122], { vary: 0.34, moss: 0.35, rough: 0.78, lichen: 0.2, age: 0.3, mortar: 0.1, fix: 0.3 }),
  setts: stone('norman', [0.160, 0.152, 0.142], [0.118, 0.114, 0.108], { scale: 0.6, vary: 0.38, moss: 0.4, rough: 0.76, lichen: 0.1, age: 0.2, mortar: 0.1, fix: 0.3 }),
  steps: trim([0.200, 0.190, 0.174], [0.158, 0.152, 0.142], { joint: 1.3, rough: 0.75, moss: 0.3 }),
  // --- roofs ---
  slate: slate('slate', [0.058, 0.064, 0.078], [0.036, 0.040, 0.050]),
  slate_blue: slate('slate', [0.042, 0.062, 0.108], [0.028, 0.041, 0.072], { rough: 0.8, moss: 0.25 }),
  slate_green: slate('slate', [0.060, 0.088, 0.070], [0.038, 0.058, 0.047], { moss: 0.5 }),
  slate_purple: slate('slate', [0.086, 0.058, 0.086], [0.056, 0.040, 0.060]),
  slate_warm: slate('slate', [0.120, 0.070, 0.052], [0.080, 0.050, 0.042], { moss: 0.35 }),
  slate_moss: slate('slate', [0.064, 0.068, 0.064], [0.042, 0.046, 0.044], { moss: 0.8, lichen: 0.8, vary: 0.6 }),
  slate_scale: slate('fishscale', [0.056, 0.064, 0.084], [0.038, 0.044, 0.058], { scale: 1.5, band: 3.2 }),
  slate_band: slate('slate', [0.052, 0.064, 0.088], [0.036, 0.044, 0.060], { band: 4.5 }),
  stoneslate: slate('stoneslate', [0.150, 0.128, 0.100], [0.100, 0.090, 0.076], { scale: 1.1, rough: 0.9, moss: 0.85, lichen: 0.85, vary: 0.5 }),
  shingle: slate('stoneslate', [0.105, 0.078, 0.056], [0.066, 0.052, 0.040], { scale: 0.7, rough: 0.9, moss: 0.6, lichen: 0.4, vary: 0.5 }),
  lead: sheet('lead', [0.205, 0.212, 0.220], [0.110, 0.116, 0.126], { rough: 0.68, metal: 0.25 }),
  copper: sheet('copper', [0.100, 0.190, 0.162], [0.058, 0.112, 0.100], { rough: 0.68, metal: 0.15 }),
  copper_dark: sheet('copper', [0.085, 0.155, 0.135], [0.072, 0.078, 0.064], { rough: 0.65, metal: 0.3 }),
  // --- timber & metal ---
  oak: wood([0.150, 0.098, 0.058], [0.075, 0.048, 0.030]),
  oak_h: wood([0.150, 0.098, 0.058], [0.075, 0.048, 0.030], { horiz: 1 }),
  timber: wood([0.110, 0.088, 0.068], [0.052, 0.042, 0.034], { moss: 0.3 }),
  timber_h: wood([0.110, 0.088, 0.068], [0.052, 0.042, 0.034], { horiz: 1, moss: 0.3 }),
  iron: metal([0.090, 0.088, 0.086], [0.110, 0.060, 0.035], { rough: 0.5, metal: 0.8, patina: 0.35, keep: 0.2 }),
  bronze: metal([0.460, 0.330, 0.200], [0.110, 0.170, 0.145], { rough: 0.42, patina: 0.55, keep: 0.1 }),
  bellmetal: metal([0.300, 0.205, 0.115], [0.120, 0.125, 0.095], { rough: 0.48, metal: 0.8, patina: 0.38, keep: 0.6 }),
  brass: metal([0.780, 0.580, 0.280], [0.300, 0.230, 0.120], { rough: 0.3, patina: 0.25, keep: 0.7 }),
  gilt: metal([0.720, 0.540, 0.280], [0.400, 0.310, 0.170], { rough: 0.36, patina: 0.3, keep: 0.8, bump: 0.2 }),
  vane: metal([0.700, 0.400, 0.260], [0.130, 0.260, 0.210], { rough: 0.38, patina: 0.55, keep: 0.1 }),
  leadwork: metal([0.230, 0.236, 0.245], [0.160, 0.165, 0.172], { rough: 0.6, metal: 0.4, patina: 0.5, keep: 0.5 }),
  // --- misc ---
  clay: { userId: K.plain, color: [0.230, 0.120, 0.075], color2: [0.160, 0.090, 0.060], roughness: 0.85, scale: 2 },
  dark: { userId: K.dark, color: [0.012, 0.011, 0.010], roughness: 1, specular: 0.1, snow: 0 },
  soot: { userId: K.dark, color: [0.020, 0.019, 0.018], roughness: 1, specular: 0.2 },
  rock: { userId: K.rock, color: [0.165, 0.150, 0.128], color2: [0.085, 0.080, 0.074], roughness: 0.9, params: [0, 0, 0, 1], params2: [0.8, 0.6, 0.8, 0.5] },
  cave: { userId: K.rock, color: [0.120, 0.115, 0.108], color2: [0.060, 0.058, 0.056], roughness: 0.6, scale: 1.4, interior: true, params: [0, 0, 0, 0.6], params2: [0, 0.2, 0.8, 0.5] },
  cave_stone: { ...stone('rubble', [0.150, 0.145, 0.135], [0.110, 0.108, 0.104], { scale: 1.3, moss: 0.2, lichen: 0 }), interior: true },
  inner: { ...stone('ashlar', [0.200, 0.190, 0.172], [0.160, 0.152, 0.140], { weather: 0.3, moss: 0, lichen: 0 }), interior: true },
  turf: { userId: K.turf, color: [0.085, 0.110, 0.035], color2: [0.045, 0.065, 0.022], roughness: 0.95 },
  moss: { userId: K.turf, color: [0.075, 0.095, 0.025], color2: [0.035, 0.050, 0.014], roughness: 0.95 },
  soil: { userId: K.plain, color: [0.070, 0.052, 0.036], color2: [0.045, 0.034, 0.025], roughness: 1 },
  ice: { userId: K.ice, color: [0.62, 0.72, 0.80], roughness: 0.15, snow: 0, wet: 0 },
  snowcap: { userId: K.plain, color: [0.82, 0.85, 0.90], color2: [0.76, 0.80, 0.86], roughness: 0.6, snow: 0, wet: 0, bump: 0.5 },
  guano: { userId: K.plain, color: [0.55, 0.54, 0.50], color2: [0.40, 0.39, 0.36], roughness: 0.9 },
  pool: { userId: K.water, color: [0.015, 0.025, 0.025], roughness: 0.05, params: [1, 0, 0, 0], snow: 0.3 },
  cloth_plain: { userId: K.plain, color: [0.5, 0.5, 0.5], color2: [0.4, 0.4, 0.4], roughness: 0.95, sheen: 0.4 },
  // --- glazing & light ---
  window: { userId: K.window, color: [0.02, 0.02, 0.02], roughness: 0.1, snow: 0, wet: 0 },
  glass: { userId: K.window, color: [0.02, 0.02, 0.02], roughness: 0.05, renderClass: 'transparent', doubleSided: true, snow: 0, wet: 0, _glass: true },
  lamp: lamp([1.0, 0.54, 0.20], 6),
  lamp_soft: lamp([1.0, 0.52, 0.20], 2.2, { flicker: 0.08 }),
  lamp_dim: lamp([1.0, 0.48, 0.18], 0.9, { flicker: 0.06 }),
  fire: lamp([1.0, 0.42, 0.10], 12, { flicker: 0.35, day: 0.25 }),
  ember: lamp([1.0, 0.30, 0.06], 4, { flicker: 0.3, day: 0.4 }),
  beacon: lamp([1.0, 0.62, 0.28], 10, { flicker: 0.15, day: 0.012 }),
  clock: { userId: K.clock, color: [0.5, 0.5, 0.5], params: [4, 1.6, 0, 0], snow: 0 },
};

// ------------------------------------------------------------------ registry usable without a GPU
const names = Object.keys(MATS);
const SLOT_BASE = 60000;
export const SLOTS = { $wall: 1, $trim: 2, $roof: 3, $accent: 4 };
let idMap = new Map(names.map((n, i) => [n, i + 1]));
for (const [n, s] of Object.entries(SLOTS)) idMap.set(n, SLOT_BASE + s);
let groupFn = (() => { const m = new Map(); return (g) => { if (!m.has(g)) m.set(g, m.size + 1); return m.get(g); }; })();
export const matKind = (id) => { for (const [n, i] of idMap) if (i === id) return MATS[n]; return null; };
export const matTable = () => { const t = new Map(); for (const [n, i] of idMap) if (MATS[n]) t.set(i, { name: n, ...MATS[n] }); return t; };
export function installResolvers() {
  setResolvers((n) => { const i = idMap.get(n); if (i === undefined) throw new Error(`castle: unknown material '${n}'`); return i; }, (g) => groupFn(g));
}
installResolvers();

// ------------------------------------------------------------------ CPU-side tables
export class Tables {
  constructor() {
    this.facades = [null]; this.windows = [new Float32Array(16)]; this.palettes = [[0, 0, 0, 0]]; this.palKey = new Map();
    this.atlasW = 4096; this.atlasH = 4096; this.texel = 0.3; // metres per texel
    this.shelf = { x: 0, y: 0, h: 0 };
  }
  /** Window record. Returns index. */
  addWindow(o) {
    const r = new Float32Array(16);
    r.set([o.w, o.h, o.seed ?? Math.random(), o.kind || 0, o.drop ?? 1.1, o.depth ?? 6, o.halfW ?? Math.max(2.5, o.w), o.ceil ?? 1.0,
      o.temp ?? 0.5, o.gain ?? 1, o.curtain ?? 0, o.flags || 0, o.lead || 0, o.lightW || 1, o.art || 0, o.built || 0]);
    this.windows.push(r); return this.windows.length - 1;
  }
  palette(wall, trimM, roof, accent = 'trim') {
    const key = [wall, trimM, roof, accent].join();
    if (!this.palKey.has(key)) { this.palKey.set(key, this.palettes.length); this.palettes.push([wall, trimM, roof, accent].map((n) => idMap.get(n))); }
    return this.palKey.get(key);
  }
  /** Allocate a facade region in the weathering atlas covering uv rect [u0,u0+w]x[v0,v0+h]. */
  addFacade(u0, v0, w, h) {
    let t = this.texel; const maxSide = 400;
    if (Math.max(w, h) / t > maxSide) t = Math.max(w, h) / maxSide;
    const pw = Math.max(2, Math.ceil(w / t)), ph = Math.max(2, Math.ceil(h / t));
    const f = { id: this.facades.length, u0, v0, w, h, pw, ph, t, data: new Uint8ClampedArray(pw * ph * 4) };
    this.facades.push(f); return f;
  }
  packAtlas() {
    const list = this.facades.slice(1).sort((a, b) => b.ph - a.ph);
    let total = 0; for (const f of list) total += (f.pw + 2) * (f.ph + 2);
    let W = 2048; while (W * W < total * 1.25 && W < 8192) W *= 2;
    let x = 1, y = 1, sh = 0;
    for (const f of list) { if (x + f.pw + 1 > W) { x = 1; y += sh + 2; sh = 0; } f.x = x; f.y = y; x += f.pw + 2; sh = Math.max(sh, f.ph); }
    const H = Math.max(4, y + sh + 2);
    const img = new Uint8Array(W * H * 4);
    for (const f of list) for (let j = -1; j <= f.ph; j++) {
      const sj = Math.min(f.ph - 1, Math.max(0, j)), src = f.data.subarray(sj * f.pw * 4, (sj + 1) * f.pw * 4), o = ((f.y + j) * W + f.x) * 4;
      img.set(src, o); img.set(src.subarray(0, 4), o - 4); img.set(src.subarray(src.length - 4), o + f.pw * 4);
    }
    this.atlas = { W, H, img }; return this.atlas;
  }
}

/** Painting helpers on a facade region. ch: 0 streak, 1 damp, 2 soot, 3 macro occlusion. */
export const paint = {
  put(f, i, j, ch, v) { if (i < 0 || j < 0 || i >= f.pw || j >= f.ph) return; const o = (j * f.pw + i) * 4 + ch; if (v * 255 > f.data[o]) f.data[o] = v * 255; },
  /** Streak hanging down from (u0..u1, v). */
  streak(f, u0, u1, v, length, k = 1, ch = 0) {
    const i0 = Math.floor((u0 - f.u0) / f.t), i1 = Math.ceil((u1 - f.u0) / f.t), j1 = Math.floor((v - f.v0) / f.t), n = Math.ceil(length / f.t);
    for (let i = i0; i < i1; i++) {
      const e = Math.min(i - i0 + 1, i1 - i) / Math.max(1, Math.min(4, (i1 - i0) / 2));
      const r = 0.6 + 0.25 * Math.sin(i * 0.9 + f.id + v) + 0.15 * Math.sin(i * 2.3 + v * 3.1);
      const len = n * r;
      for (let d = 0; d < len; d++) paint.put(f, i, j1 - d, ch, k * Math.min(1, e) * Math.pow(1 - d / len, 1.3));
    }
  },
  blob(f, u, v, ru, rv, k = 1, ch = 1) {
    const ci = (u - f.u0) / f.t, cj = (v - f.v0) / f.t, a = ru / f.t, b = rv / f.t;
    for (let j = Math.floor(cj - b); j <= cj + b; j++) for (let i = Math.floor(ci - a); i <= ci + a; i++) { const d = Math.hypot((i - ci) / a, (j - cj) / b); if (d < 1) paint.put(f, i, j, ch, k * (1 - d * d)); }
  },
  /** Band rising from ground(u) upward. */
  rise(f, groundAt, height, k = 1, ch = 1) {
    for (let i = 0; i < f.pw; i++) { const g = groundAt(f.u0 + (i + 0.5) * f.t); const j0 = Math.floor((g - f.v0) / f.t), n = Math.ceil((height * (0.7 + 0.3 * Math.sin(i * 0.37 + f.id) + 0.2 * Math.sin(i * 1.3))) / f.t);
      for (let d = -3; d < n; d++) paint.put(f, i, j0 + d, ch, k * (d < 0 ? 1 : 1 - d / n)); }
  },
  /** Soft occlusion band hanging below v. */
  shade(f, u0, u1, v, length, k = 1, ch = 3, dir = -1) {
    const i0 = Math.max(0, Math.floor((u0 - f.u0) / f.t)), i1 = Math.min(f.pw, Math.ceil((u1 - f.u0) / f.t)), j1 = Math.floor((v - f.v0) / f.t), n = Math.max(1, Math.ceil(length / f.t));
    for (let d = 0; d < n; d++) { const a = k * (1 - d / n) ** 1.5; for (let i = i0; i < i1; i++) paint.put(f, i, j1 + d * dir, ch, a); }
  },
  /** Soft occlusion around a rectangle (applied masses, reveals). */
  halo(f, u0, v0, u1, v1, r, k = 1, ch = 3, inner = 0) {
    const i0 = Math.max(0, Math.floor((u0 - r - f.u0) / f.t)), i1 = Math.min(f.pw - 1, Math.ceil((u1 + r - f.u0) / f.t));
    const j0 = Math.max(0, Math.floor((v0 - r - f.v0) / f.t)), j1 = Math.min(f.ph - 1, Math.ceil((v1 + r - f.v0) / f.t));
    for (let j = j0; j <= j1; j++) { const v = f.v0 + (j + 0.5) * f.t, dv = Math.max(v0 - v, v - v1, 0);
      for (let i = i0; i <= i1; i++) { const u = f.u0 + (i + 0.5) * f.t, du = Math.max(u0 - u, u - u1, 0), d = Math.sqrt(du * du + dv * dv);
        if (d >= r) continue; const a = d <= 0 ? (inner || k) : k * (1 - d / r) ** 1.6, o = (j * f.pw + i) * 4 + ch; if (a * 255 > f.data[o]) f.data[o] = a * 255; } }
  },
  plume(f, u, v, w, h, k = 1, ch = 2) { // rising plume (soot above a fire)
    const n = Math.ceil(h / f.t), j0 = Math.floor((v - f.v0) / f.t), ci = (u - f.u0) / f.t;
    for (let d = 0; d < n; d++) { const t = d / n, hw = (w * (0.5 + t)) / f.t; for (let i = Math.floor(ci - hw); i <= ci + hw; i++) paint.put(f, i, j0 + d, ch, k * (1 - t) * (1 - Math.abs(i - ci) / (hw + 1))); }
  },
};

// ------------------------------------------------------------------ GPU side
export async function createMaterials(ctx, { early = false } = {}) {
  const { bakeTextures } = await import('./bake.js');
  const { makeArtTexture, takeArt } = await import('./art.js');
  const { MAIN_CODE, MAIN_VERTEX, MAIN_SURFACE } = await import('./shaderMain.js');
  const { GLASS_VERTEX, GLASS_SURFACE, GLASS_SHADE } = await import('./shaderGlass.js');
  const gpu = ctx.gpu;
  const tex = await bakeTextures(gpu, early);
  const art = makeArtTexture(gpu, await takeArt());
  const cfg = new Float32Array(20);
  cfg.set([1.1, 1, 1, 0, 28, 40, 1, 1, 0, 12, 140, 1.2, 1, 0, 0, 0]);
  const cfgBuf = gpu.createBuffer({ label: 'castle.cfg', data: cfg, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const smp = gpu.device.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat', maxAnisotropy: 8 });
  const dummyA = gpu.createTexture({ size: [1, 1], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  const dummyD = gpu.createBuffer({ size: 1024, usage: GPUBufferUsage.STORAGE });
  const vol = gpu.createTexture({ label: 'castle.vol', size: [VOL.nx, VOL.ny, VOL.nz], dimension: '3d', format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  const res = [cfgBuf, tex.A, tex.B, tex.D, tex.ID, dummyA, dummyD, smp, art, vol.createView()];
  const types = ['uniform', 'textureArray', 'textureArray', 'textureArray', 'textureArray', 'texture', 'storage', 'sampler', 'textureArray', 'texture3d'];
  const bindings = () => types.map((type, i) => ({ type, resource: res[i] }));
  const shaders = [];
  const makeShader = async (def) => { const sh = await ctx.renderer.createShader({ ...def, code: COMMON + (def.code || ''), bindings: bindings() }); shaders.push(sh); return sh; };
  const [main, glass] = await Promise.all([
    makeShader({ name: 'castle_main', code: MAIN_CODE, vertex: MAIN_VERTEX, surface: MAIN_SURFACE }),
    makeShader({ name: 'castle_glass', vertex: GLASS_VERTEX, surface: GLASS_SURFACE, shade: GLASS_SHADE }),
  ]);
  idMap = new Map();
  for (const n of names) { const { _glass, ...d } = MATS[n]; idMap.set(n, ctx.materials.register('castle_' + n, { moss: 0, ...d, shader: _glass ? glass : main })); }
  const slotDef = { $wall: 'earlyEnglish', $trim: 'trim', $roof: 'slate', $accent: 'trim' };
  for (const [n, s] of Object.entries(SLOTS)) { const d = MATS[slotDef[n]]; idMap.set(n, ctx.materials.register('castle_slot' + s, { moss: 0, ...d, userId: d.userId | (s << 8), shader: main })); }
  groupFn = (g) => ctx.lights.groupId(g);
  installResolvers();

  const M = {
    main, glass, makeShader, cfg, tex, art, code: { MAIN_CODE, MAIN_VERTEX, MAIN_SURFACE },
    id: (n) => idMap.get(n),
    flushCfg() { gpu.write(cfgBuf, cfg); },
    /** Upload tables once generation is done. */
    upload(T) {
      if (T.volume) { gpu.device.queue.writeTexture({ texture: vol }, T.volume, { bytesPerRow: VOL.nx * 4, rowsPerImage: VOL.ny }, [VOL.nx, VOL.ny, VOL.nz]); T.volume = null; }
      const A = T.packAtlas();
      const at = gpu.createTexture({ label: 'castle.atlas', size: [A.W, A.H], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
      gpu.device.queue.writeTexture({ texture: at }, A.img, { bytesPerRow: A.W * 4 }, [A.W, A.H]);
      const tableBase = HDR, facBase = tableBase + tex.table.length / 4, winBase = facBase + T.facades.length * FAC_STRIDE, palBase = winBase + T.windows.length * WIN_STRIDE;
      const D = new Float32Array((palBase + T.palettes.length) * 4);
      D.set([tableBase, facBase, winBase, palBase]);
      LAYOUT_NAMES.forEach((n, i) => D.set([tex.offsets[i], getLayout(n).count, 0, 0], (1 + i) * 4));
      D.set(tex.table, tableBase * 4);
      T.facades.forEach((f, i) => { if (f) D.set([f.x / A.W, f.y / A.H, f.pw / A.W, f.ph / A.H, f.u0, f.v0, 1 / (f.pw * f.t), 1 / (f.ph * f.t)], (facBase + i * 2) * 4); });
      T.windows.forEach((w, i) => D.set(w, (winBase + i * 4) * 4));
      T.palettes.forEach((p, i) => D.set(p, (palBase + i) * 4));
      const buf = gpu.createBuffer({ label: 'castle.data', data: D, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
      res[5] = at; res[6] = buf;
      for (const sh of shaders) { sh.bindings = res.slice(); if (sh.makeBindGroup) sh.bindGroup = sh.makeBindGroup(sh.bindings); }
      M.data = D; M.winBase = winBase; M.buf = buf;
    },
    setWindowBuilt(i, v) { const o = (M.winBase + i * 4) * 4 + 15; if (M.data[o] === v) return; M.data[o] = v; M.dirty = true; },
    flushWindows() { if (!M.dirty) return; M.dirty = false; const o = M.winBase * 16, n = (M.data[3] - M.winBase) * 16; gpu.device.queue.writeBuffer(M.buf, o, M.data.buffer, o, n); },
  };
  return M;
}
