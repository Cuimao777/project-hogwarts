// Lighting of the water medium, shared by the surface and the underwater composite.

export function fallsWGSL(plan, fitted) {
  const f = (v) => v.toFixed(2);
  // The landscape fits each fall to the real drop and draws its own foam pool there, so follow its landing
  // points and add only a lighter, tighter fringe.
  const own = Array.isArray(fitted) && fitted.length > 0;
  const list = (own ? fitted : plan.waterfalls || []).filter((w) => w && w.bottom && w.bottom[1] < 3 && w.width > 0);
  const rad = (w) => (own ? w.width * 0.6 + 2 : w.width * 0.9 + 3);
  const reach = own ? '1.8' : '2.6';
  const gain = (w) => { if (!own) return ''; const drop = w.drop ?? (w.top ? w.top[1] - w.bottom[1] : 20); return ` * ${f(0.3 + 0.3 * Math.min(1, Math.max(0, (drop - 10) / 40)))}`; };
  return /* wgsl */`
fn lkFalls(p: vec2f, t: f32) -> f32 {
  var o = 0.0;
  ${list.map((w) => `{ let r = ${f(rad(w))}; let d = length(p - vec2f(${f(w.bottom[0])}, ${f(w.bottom[2])}));
    if (d < r * 3.0) { let n = lkBake((p - vec2f(${f(w.bottom[0])}, ${f(w.bottom[2])})) / (r * 2.0) + vec2f(t * 0.01, 0.0), 1, 2.0).r;
      let ring = 0.5 + 0.5 * sin(d * 1.3 - t * 2.2 + n * 6.0);
      o = max(o, (1.0 - smoothstep(r * 0.3, r * ${reach}, d + (n - 0.5) * r)) * (0.55 + 0.45 * ring)${gain(w)}); } }`).join('\n  ')}
  return o;
}`;
}

export const OPTICS_WGSL = /* wgsl */`
fn lkAmbientUp(p: vec3f) -> vec3f { return lkU.amb.rgb; }
fn lkAmbientIn() -> vec3f { return lkU.amb.rgb; }

fn lkIceCover(p: vec2f, fd: vec4f) -> f32 {
  let k = lkU.env.z;
  if (k < 0.01) { return 0.0; }
  let n = lkBake(p / 420.0, 1, 2.0).r;
  let n2 = lkBake(p / 60.0, 1, 3.0).g;
  // sheltered, shallow margins freeze first
  let reach = (12.0 + 18.0 * smoothstep(0.35, 0.7, n)) * k;
  let c = 1.0 - max(fd.y, -2.0) / max(reach, 0.1) + (n2 - 0.5) * 0.7;
  let shallow = 1.0 - smoothstep(3.0, 10.0, -fd.x);
  return saturate(c) * shallow * (1.0 - lkHarbourShelter(p)) * smoothstep(0.0, 0.3, k);
}

// sub-pixel sparkle with distance-adaptive cell size; mean ~1
fn lkGlitter(p: vec2f, fp: f32, t: f32, g: vec2f) -> f32 {
  let lv = log2(max(fp * 2.5, 0.01));
  let l0 = floor(lv); let fr = lv - l0;
  var r = 0.0;
  for (var k = 0; k < 2; k++) {
    let cs = exp2(l0 + f32(k));
    let q = p / cs + g * 3.0;
    let c = floor(q); let f = fract(q) - 0.5;
    let h = hash22(c + l0 * 17.0 + f32(k));
    let tw = sin(t * (2.0 + h.x * 5.0) + h.y * 60.0) * 0.5 + 0.5;
    let s = pow(tw, 10.0) * 11.0 * (1.0 - smoothstep(0.2, 0.75, length(f)));
    r += s * select(1.0 - fr, fr, k == 1);
  }
  return 0.25 + r * 1.6;
}

// >0 when the near-plane point under this pixel is below the surface (metres, scaled)
fn lkUnderAt(uv: vec2f) -> f32 {
  let rd = viewRay(uv);
  let np = view.camPos.xyz + rd * (lkU.misc.y / max(dot(rd, view.camFwd.xyz), 0.1));
  let fd = lkField(np.xz);
  return lkU.time.z + lkHeight(np.xz, fd, 0.0).x - np.y;
}

// ---------- participating medium ----------
// Radiance scattered toward the viewer per unit, for a fully developed medium at depth d.
fn lkMediumLight(d: f32) -> vec3f { return lkU.light.rgb * lkDown(d); }

fn lkInscatter(ro: vec3f, rd: vec3f, dist: f32) -> vec3f {
  // Closed-form integral of in-scattering where the source decays exponentially with depth.
  let ext = lkU.ext.rgb;
  let k = lkU.downK.rgb;
  let d0 = max(lkU.time.z - ro.y, 0.0);
  let comp = 1.0 / (1.0 + d0 * 0.022);
  let kk = k * comp * comp;
  let a = ext - kk * rd.y;               // rd.y<0 goes deeper
  let aa = max(a, ext * 0.25);
  let L0 = lkMediumLight(d0);
  let I = L0 * (1.0 - exp(-aa * dist)) / aa;
  return I * ext * lkU.scatW.rgb;
}

fn lkPhaseW(rd: vec3f) -> f32 {
  let mu = dot(rd, lkU.lightDirW.xyz);
  return mix(1.0, 0.55 + 4.0 * PI * lkHG(mu, 0.6) * 0.45, lkU.light.w);
}
`;
