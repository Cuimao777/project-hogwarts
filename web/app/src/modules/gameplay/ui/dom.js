import { esc, hashString, clamp } from '../util.js';
import { HOUSES, one } from '../names.js';
import { isZh, setLang } from '../../../i18n/lang.js';

export function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  if (attrs) for (const k in attrs) {
    const v = attrs[k];
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k === 'style') e.style.cssText = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e && k !== 'list' && typeof v !== 'string') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(9)) if (c !== null && c !== undefined && c !== false) e.append(c.nodeType ? c : document.createTextNode(c));
  return e;
}
/** Markup for a [zh, en] pair in the current interface language. */
export const bi = (zh, en) => esc(one(zh, en));
export const biBlock = bi;
/** Label and action of the language switch. */
export const langLabel = () => (isZh() ? 'English' : '中文');
export const toggleLang = () => setLang(isZh() ? 'en' : 'zh');

export function btn(label, fn, o = {}) {
  const [zh, en] = Array.isArray(label) ? label : [label, ''];
  const b = h('button', { class: 'btn' + (o.cls ? ' ' + o.cls : ''), html: bi(zh, en), title: o.title ? one(o.title) : null, disabled: !!o.disabled, tabindex: '-1' });
  b.addEventListener('click', (e) => { e.stopPropagation(); b.blur(); fn(e, b); });
  if (o.id) b.dataset.id = o.id;
  return b;
}

export function slider({ label, min, max, step = 0.01, get, set, fmt = (v) => (+v).toFixed(step >= 1 ? 0 : step >= 0.1 ? 1 : 2), log = false, map, disabled }) {
  // map: {to(v)->0..1, from(t)->v}
  const M = map || (log ? { to: (v) => Math.log(v / min) / Math.log(max / min), from: (t) => min * Math.pow(max / min, t) } : null);
  const inp = h('input', { type: 'range', min: M ? 0 : min, max: M ? 1 : max, step: M ? 0.001 : step, disabled: !!disabled, tabindex: '-1' });
  const out = h('output');
  const paint = () => { const p = ((inp.value - inp.min) / (inp.max - inp.min)) * 100; inp.style.setProperty('--p', p + '%'); };
  let drag = false;
  inp.addEventListener('input', () => { const v = M ? M.from(+inp.value) : +inp.value; set(v); out.textContent = fmt(get()); paint(); });
  inp.addEventListener('pointerdown', () => (drag = true));
  const end = () => { drag = false; inp.blur(); };
  inp.addEventListener('change', end); inp.addEventListener('pointerup', end);
  const [zh, en] = Array.isArray(label) ? label : [label, ''];
  const row = h('div', { class: 'row' }, h('label', { html: biBlock(zh, en) }), inp, out);
  row.sync = () => { if (drag) return; const v = get(); if (v === undefined || v === null || !isFinite(v)) return; inp.value = M ? clamp(M.to(Math.max(v, log ? min : -Infinity)), 0, 1) : v; out.textContent = fmt(v); paint(); };
  row.input = inp; row.sync();
  return row;
}

export function check(label, get, set) {
  const c = h('div', { class: 'chk', html: `<i></i><span>${bi(label)}</span>` });
  c.sync = () => c.classList.toggle('sel', !!get());
  c.addEventListener('click', () => { set(!get()); c.sync(); });
  c.sync();
  return c;
}

export function choice(options, get, set, { cls = 'btns', short = false } = {}) {
  const box = h('div', { class: cls });
  for (const [v, zh, en, dis] of options) { const b = btn([zh, en], () => { set(v); box.sync(); }, { short, disabled: dis }); b._v = v; box.append(b); }
  box.sync = () => { const v = get(); for (const b of box.children) b.classList.toggle('sel', b._v === v); };
  box.sync();
  return box;
}

export function select(options, get, set) {
  const s = h('select', { tabindex: '-1' });
  options.forEach(([v, label], i) => s.append(h('option', { value: String(i) }, one(label))));
  s.addEventListener('change', () => { set(options[+s.value][0]); s.blur(); });
  s.sync = () => { if (document.activeElement === s) return; const i = options.findIndex((o) => o[0] === get()); if (i >= 0) s.value = String(i); };
  s.sync();
  return s;
}

export const syncAll = (root) => { for (const e of root.querySelectorAll('*')) if (e.sync) e.sync(); };

// ---------------------------------------------------------------- ornaments
export const flourish = (cls = 'orn') => `<svg class="${cls}" viewBox="0 0 320 16" fill="none" stroke="currentColor" stroke-width="1" preserveAspectRatio="xMidYMid meet">
<path d="M10 8H128M192 8H310" opacity=".7"/><path d="M128 8c8 0 10-6 16-6s6 6 2 6-3-3 0-3M128 8c8 0 10 6 16 6s6-6 2-6M192 8c-8 0-10-6-16-6s-6 6-2 6 3-3 0-3M192 8c-8 0-10 6-16 6s-6-6-2-6"/>
<path d="M160 2l5 6-5 6-5-6z" fill="currentColor" stroke="none"/><circle cx="6" cy="8" r="1.6" fill="currentColor" stroke="none"/><circle cx="314" cy="8" r="1.6" fill="currentColor" stroke="none"/></svg>`;

const GLYPHS = {
  lumos: '<circle cx="16" cy="16" r="4"/><path d="M16 3v6M16 23v6M3 16h6M23 16h6M7 7l4 4M21 21l4 4M25 7l-4 4M11 21l-4 4"/>',
  nox: '<path d="M20 5a11 11 0 1 0 7 17A10 10 0 0 1 20 5z"/>',
  incendio: '<path d="M16 3c2 7 9 10 9 17a9 9 0 0 1-18 0c0-4 3-6 4-10 2 3 3 4 3 7 3-4 3-9 2-14z"/>',
  accio: '<path d="M27 6C14 6 8 12 8 24M8 24l-4-6M8 24l7-3"/><circle cx="26" cy="6" r="2"/>',
  levioso: '<path d="M9 13l7-5 7 5-7 5zM16 18v9M12 23l4 4 4-4" transform="rotate(180 16 16)"/>',
  reparo: '<path d="M16 4l10 6v12l-10 6-10-6V10zM16 4l-3 9 6 5-3 10"/>',
  alohomora: '<circle cx="11" cy="16" r="6"/><path d="M17 16h12M25 16v5M29 16v4"/>',
  patronus: '<path d="M16 28V14M16 14c-6-2-9-6-9-11M16 14c6-2 9-6 9-11M10 11L5 12M22 11l5 1M8 7L4 6M24 7l4-1M16 20l-5 4M16 20l5 4"/>',
  ventus: '<path d="M4 12h15a4 4 0 1 0-4-4M4 18h21a4 4 0 1 1-4 4M8 24h7"/>',
  tempestas: '<path d="M9 19a6 6 0 0 1 1-12 8 8 0 0 1 14 3 5 5 0 0 1 0 9zM17 17l-4 7h5l-3 6"/>',
  lumina: '<path d="M10 6v8M6 10h8M22 14v10M17 19h10M11 22v5M8.5 24.5h5"/>',
  shield: '<path d="M4 17a12 12 0 0 1 24 0c-2-2-6-2-8 0-2-2-6-2-8 0-2-2-6-2-8 0zM16 17v8a2.5 2.5 0 0 1-5 0M16 5V3"/>',
  runes: '<path d="M12 4v24M12 6l10 6-10 6 10 10"/>',
};
export function glyph(id) {
  let g = GLYPHS[id];
  if (!g) { const s = hashString(String(id)); g = '<path d="M16 4v24"/>'; for (let i = 0; i < 4; i++) { const y = 7 + i * 5, d = (s >> i) & 1 ? 8 : -8; if ((s >> (i + 5)) & 1 || i === 0) g += `<path d="M16 ${y}l${d} ${(s >> (i + 9)) & 1 ? 5 : -3}"/>`; } }
  return `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">${g}</svg>`;
}
export const hourglass = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M5 2h10M5 18h10M6 2c0 5 4 6 4 8s-4 3-4 8M14 2c0 5-4 6-4 8s4 3 4 8"/><path d="M8 16.5h4L10 14z" fill="currentColor"/></svg>';

export function crest(house) {
  const H = HOUSES[house] || { color: '#4a3d30', color2: '#b8955a' };
  const charge = {
    gryffindor: '<path d="M22 12l3 8 8-3-4 7 7 4-8 1 1 8-7-5-7 5 1-8-8-1 7-4-4-7 8 3z"/>',
    slytherin: '<path d="M27 14c-8-4-13 3-6 7s3 11-6 8" fill="none" stroke-width="3.4" stroke-linecap="round"/><circle cx="27" cy="14" r="2.6"/>',
    ravenclaw: '<path d="M22 30V17M22 19C17 12 12 13 9 16c4 0 6 2 6 4 3-1 5 1 7 4 2-3 4-5 7-4 0-2 2-4 6-4-3-3-8-4-13 3zM18 33l4-4 4 4z"/>',
    hufflepuff: '<path d="M22 13c7 5 9 11 9 14a9 6 0 0 1-18 0c0-3 2-9 9-14zM22 16v18" /><path d="M22 15v20" stroke-width="3"/>',
  }[house] || '<path d="M22 13l3 8 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1z"/>';
  const c2 = house === 'hufflepuff' ? '#2a241c' : H.color2;
  return `<svg viewBox="0 0 44 52"><path d="M3 3h38v22c0 13-10 20-19 24C13 45 3 38 3 25z" fill="${H.color}" stroke="#2e2015" stroke-width="1.5"/>
<path d="M6.5 6.5h31V25c0 10-8 16.5-15.5 20C14.500 41.500 6.500 35 6.500 25z" fill="none" stroke="${c2}" stroke-width="1" opacity=".7"/><g fill="${c2}" stroke="${c2}" stroke-width=".6">${charge}</g></svg>`;
}
