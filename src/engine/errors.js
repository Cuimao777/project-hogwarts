// Central error log. Every subsystem reports here; the capture harness reads it.
const errors = [];
const seen = new Map();
const listeners = [];

export function reportError(source, err, extra) {
  let message = err instanceof Error ? (err.stack || err.message) : String(err?.message ?? err);
  if (extra) message += `\n${extra}`;
  const key = source + '|' + message.slice(0, 200);
  const prev = seen.get(key);
  if (prev) { prev.count++; return prev; }
  const e = { source, message, count: 1, time: performance.now() };
  seen.set(key, e);
  if (errors.length < 200) errors.push(e);
  console.error(`[hogwarts:${source}] ${message}`);
  for (const l of listeners) { try { l(e); } catch {} }
  return e;
}
export function reportWarning(source, msg) { console.warn(`[hogwarts:${source}] ${msg}`); }
export const getErrors = () => errors.map((e) => ({ ...e }));
export const clearErrors = () => { errors.length = 0; seen.clear(); };
export const onError = (fn) => listeners.push(fn);
