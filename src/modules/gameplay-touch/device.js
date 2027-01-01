// Device detection and the mobile performance profile. Shared by the full world and the lite edition.
// No imports, so the lite bundler can take it on its own.

const off = (v) => v === '0' || v === 'false' || v === 'off' || v === 'no';

/** Phones and tablets, including iPads that report a desktop user agent. */
export function isMobileDevice() {
  const n = globalThis.navigator || {}, ua = n.userAgent || '';
  if (n.userAgentData?.mobile) return true;
  if (/Android|iPhone|iPad|iPod|Mobile|HarmonyOS|OpenHarmony/i.test(ua)) return true;
  return /Macintosh/.test(ua) && (n.maxTouchPoints || 0) > 1;
}

/** A device whose primary pointer is a finger. Touch laptops with a trackpad stay on desktop controls. */
export function isTouchDevice() {
  const n = globalThis.navigator || {};
  const mm = (q) => { try { return !!globalThis.matchMedia?.(q).matches; } catch { return false; } };
  const touches = (n.maxTouchPoints || 0) > 0 || 'ontouchstart' in globalThis;
  if (!touches) return false;
  return mm('(pointer: coarse)') || (isMobileDevice() && !mm('(pointer: fine)'));
}

/** ?touch=1 forces on, ?touch=0 forces off. Capture mode stays off unless forced. */
export function touchWanted(params) {
  if (params.has('touch')) return !off(params.get('touch'));
  if (params.has('capture')) return false;
  return isTouchDevice();
}

/**
 * 'off' | 'auto' | 'trim'.
 * auto: a mobile device gets the low preset and a reduced render scale.
 * trim: ?mobile=1 additionally trims the heaviest optional content. ?mobile=0 disables both.
 */
export function mobileLevel(params) {
  if (params.has('mobile')) return off(params.get('mobile')) ? 'off' : 'trim';
  if (params.has('capture')) return 'off';
  return isMobileDevice() ? 'auto' : 'off';
}

/** Render scale relative to the engine's devicePixelRatio (capped at 2). */
export function mobileScale(level, w = innerWidth, h = innerHeight, ratio = globalThis.devicePixelRatio || 1) {
  const dpr = Math.min(ratio, 2), px = Math.max(1, w * h * dpr * dpr);
  const budget = level === 'trim' ? 960 * 540 : 1280 * 720;
  const s = Math.min(level === 'trim' ? 0.6 : 0.7, Math.sqrt(budget / px));
  return Math.max(0.3, Math.round(s * 100) / 100);
}

// Existing URL parameters of the world modules.
export const TRIM_PARAMS = {
  treedensity: '0.45', nocover: '', noleaves: '', castleNoSculpt: '', relief: '0',
  npcs: '120', creatures: 'owls', owls: '40', prewarm: '0', inttex: '256', intnoprefetch: '',
};
export const TRIM_EXCLUDE = ['interiors', 'interiors-halls', 'interiors-enchanted', 'terrain-grounds'];
const LITE_TRIM = { treedensity: '0.5', nocover: '', noleaves: '', castleNoSculpt: '', relief: '0' };
const LITE_EXCLUDE = ['terrain-grounds'];

// Existing sandbox controls, applied once the world has loaded.
export const TRIM_CONTROLS = {
  'terrain.treeDetail': 0.45, 'terrain.terrainDetail': 0.7, 'terrain.grassRange': 25, 'terrain.grassDensity': 0.5, 'terrain.mist': 0.5,
  'castle.parallax': false, 'castle.impostor': 60,
  'water.reflScale': 0.25, 'water.caustics': 0, 'water.godrays': 0, 'water.spray': 0.3, 'water.ambientFleet': false,
  'rendering.volumetrics': false,
  'water-magic.density': 0.5,
};

/**
 * Fill in defaults on a URLSearchParams. Anything the user set explicitly wins.
 * Returns the list of parameters that were added.
 */
export function applyProfile(params, { lite = false, level = mobileLevel(params) } = {}) {
  const added = {};
  if (level === 'off') return { level, added };
  const def = (k, v) => { if (!params.has(k)) { params.set(k, v); added[k] = v; } };
  if (!params.has('rq') && !params.has('quality')) def('quality', 'low');
  if (!params.has('w')) def('scale', String(mobileScale(level)));
  if (level === 'trim') {
    for (const [k, v] of Object.entries(lite ? LITE_TRIM : TRIM_PARAMS)) def(k, v);
    if (!params.has('modules')) {
      const cur = (params.get('exclude') || '').split(',').filter(Boolean);
      const all = [...new Set([...cur, ...(lite ? LITE_EXCLUDE : TRIM_EXCLUDE)])].join(',');
      if (all !== cur.join(',')) { params.set('exclude', all); added.exclude = all; }
    }
  }
  return { level, added };
}

export function applyTrimControls(engine) {
  const done = [];
  for (const [id, v] of Object.entries(TRIM_CONTROLS)) {
    const c = engine.controls?.get(id);
    if (!c?.set) continue;
    try { c.set(typeof v === 'number' ? Math.min(c.max ?? v, Math.max(c.min ?? v, v)) : v); done.push(id); } catch (e) { console.warn('[touch] control', id, e); }
  }
  return done;
}
