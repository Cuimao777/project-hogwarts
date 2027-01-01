// Interface language: 'en' (default) or 'zh'. ?lang=en|zh overrides the saved choice.
// No imports, so any module can use it.
const KEY = 'hogwarts.lang';
const norm = (v) => (/^zh/i.test(v || '') ? 'zh' : /^en/i.test(v || '') ? 'en' : null);
const subs = new Set();

function initial() {
  try { const q = norm(new URLSearchParams(location.search).get('lang')); if (q) return q; } catch {}
  try { return norm(localStorage.getItem(KEY)) || 'en'; } catch { return 'en'; }
}
let lang = initial();
const mark = () => { try { document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en'; document.documentElement.dataset.lang = lang; } catch {} };
mark();

export const getLang = () => lang;
export const isZh = () => lang === 'zh';
/** Pick the string for the current language, falling back to the other one. */
export const tr = (zh, en) => (lang === 'zh' ? zh || en || '' : en || zh || '');
export function setLang(v) {
  const n = norm(v); if (!n) return lang;
  try { localStorage.setItem(KEY, n); } catch {}
  if (n !== lang) { lang = n; mark(); for (const f of [...subs]) { try { f(n); } catch (e) { console.warn('[lang]', e); } } }
  return lang;
}
export function onLang(f) { subs.add(f); return () => subs.delete(f); }
globalThis.hogwartsLang = { get: getLang, set: setLang, on: onLang, tr };
