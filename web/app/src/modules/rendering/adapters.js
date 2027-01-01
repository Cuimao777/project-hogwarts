// Narrow, fail-safe adjustments to custom shaders that evaluate snow themselves.
// Each rule matches one known expression; if the pattern is absent or the result fails to compile,
// the original shader is used untouched.
const RULES = [
  // castle roofs: let a little more snow cling to steep pitches and spires
  { test: /fn\s+c_snow\s*\(/, find: /(let\s+hold\s*=\s*)(ny\s*\*\s*[\d.]+\s*\+\s*[\d.]+)/, put: '$1$2 + rxRoofSnowHold(ny)' },
];

export function adaptSource(code) {
  if (!code) return code;
  let out = code;
  for (const r of RULES) if (r.test.test(out) && r.find.test(out)) out = out.replace(r.find, r.put);
  return out;
}

export function installAdapters(r) {
  if (r._rxAdapted) return;
  const orig = r.createShader.bind(r);
  r._rxAdapted = orig;
  r.createShader = async (def) => {
    let code = def?.code;
    try { code = adaptSource(def?.code); } catch { code = def?.code; }
    if (code === def?.code) return orig(def);
    const sh = await orig({ ...def, code });
    if (!sh.failed) return sh;
    return orig(def);
  };
}
