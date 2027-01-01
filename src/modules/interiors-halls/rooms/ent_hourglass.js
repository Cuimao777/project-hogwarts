// The four house-point hourglasses.
import { Kit, PROF, TURN, spline, bez, arc2, circle2, foil, offset2, v3, m4, lerp, clamp, saturate, smoothstep, PI, TAU, rng, noise2, opening } from '../kit.js';
import { circleCW } from '../arch.js';
import * as P from '../props.js';
import { HCOL } from '../common.js';
import { COMMON_WGSL } from '../shader.js';
import { archN, headOf, springOf, voussoirs, chevron, shaft, rosette, band, rectP } from './ent_kit.js';

// Glass profile of the lower bulb: t 0 at the bottom .. 1 at the neck.
const GR = 0.62, GH = 1.55, NECK = 0.075;
const prof = (t) => {
  // full-bellied bulb narrowing to the waist
  const belly = Math.sin(Math.min(1, t / 0.3) * PI * 0.5);
  const lo = 0.55 + 0.45 * Math.sqrt(belly);
  const hi = t < 0.3 ? 1 : Math.pow(Math.cos(((t - 0.3) / 0.7) * PI * 0.5), 1.25);
  return NECK + (GR - NECK) * (t < 0.3 ? lo : hi);
};
const Y0 = 1.25;            // bottom of lower bulb
const YN = Y0 + GH;         // neck
const YT = YN + GH;         // top of upper bulb
const FILL_LO = 0.78;       // fraction of lower bulb used at v=1
const FILL_HI = 0.72;       // fraction of upper bulb used at v=0
const NB = 18;
const SC = 1.12;            // overall scale of each hourglass

const METAL = { gryffindor: 'gold_old', slytherin: 'pewter', ravenclaw: 'bronze', hufflepuff: 'ent_gilt' };
const WOOD = { gryffindor: 'mahogany', slytherin: 'ebony', ravenclaw: 'walnut', hufflepuff: 'ebony' };
// deeper jewel tones derived from the house gem colours
const DEEP = { gryffindor: [1.0, 0.015, 0.04], slytherin: [0.02, 0.8, 0.25], ravenclaw: [0.04, 0.18, 1.0], hufflepuff: [1.0, 0.6, 0.03] };
const GAIN = { gryffindor: 1.4, slytherin: 0.9, ravenclaw: 1.6, hufflepuff: 0.85 };
const jewel = (h) => HCOL[h].gem.map((c, i) => lerp(c, DEEP[h][i], 0.7));

// Jewel shading: deep body colour, per-facet internal fire and sparse white glints.
const GEM_S = /* wgsl */`
fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  let room = hRoom(si.group);
  let lvl = 0.55 + 0.45 * hR(room, 2u).w;
  let base = si.instParams.xyz;
  let val = si.color.r;
  var N = si.normal;
  var f = si.user.x;
  var edge = 1.0;
  let t = world.time.x;
  if (si.user.y > 0.5) { // packed mass: procedural stones
    let q = vec2f(atan2(si.localPos.z, si.localPos.x) * 5.0, si.localPos.y * 16.0 + si.localPos.x * 3.0);
    let c = voronoi2(q);
    f = c.z; edge = smoothstep(0.0, 0.25, c.y);
    let h3 = hash33(vec3f(c.z * 91.0, 3.0, 7.0)) - 0.5;
    N = normalize(N + h3 * 1.4);
  }
  let V = si.V;
  let nv = saturate1(dot(N, V));
  let R = reflect(-V, N);
  // internal reflections: each facet returns a different share of light
  let fire = fract(f * 7.31 + dot(R, vec3f(0.7, 1.3, 0.9)) * 1.2);
  let body = 0.06 + 1.25 * fire * fire * (0.4 + 0.6 * fire);
  let tw = 0.85 + 0.15 * sin(t * (0.6 + f * 1.5) + f * 60.0);
  let deep = base * base * base;
  var c = mix(deep, mix(base * base, base, 0.25), saturate1(body)) * body * val * tw * edge;
  c += base * base * 0.04 * val;
  // key light from the hall
  let out = normalize(vec3f(si.worldPos.x - si.instOrigin.x, 0.0, si.worldPos.z - si.instOrigin.z) + vec3f(1e-4, 0.0, 0.0));
  let L = normalize(out * 0.6 + vec3f(0.0, 0.8, 0.0));
  c *= 0.5 + 0.75 * saturate1(dot(N, L) * 0.5 + 0.5);
  // sparse glints, mostly in the stone's own colour
  let g1 = pow(saturate1(dot(R, normalize(vec3f(0.4, 0.8, 0.45)))), 160.0) + pow(saturate1(dot(R, normalize(vec3f(-0.6, 0.5, -0.6)))), 160.0) + pow(saturate1(dot(R, normalize(vec3f(-0.5, 0.6, 0.6)))), 200.0) + pow(saturate1(dot(R, normalize(vec3f(0.7, 0.4, -0.5)))), 200.0);
  let spark = step(0.975, fract(f * 13.7 + floor(t * 0.5 + f * 10.0) * 0.618)) * pow(0.5 + 0.5 * sin(t * 3.14 + f * 50.0), 6.0);
  c += mix(base, vec3f(1.0, 0.9, 0.8), 0.35) * (g1 * 2.2 + spark * 1.2 * step(0.6, val)) * edge;
  c += base * pow(1.0 - nv, 4.0) * 0.08;
  c *= si.instParams.w * lvl * hG(6u).w;
  return vec4f(applyFog(c, si.worldPos), 1.0);
}`;

export const warmGems = (W) => (W.entGem ||= gemMaterial(W));
async function gemMaterial(W) {
  const ctx = W.ctx;
  if (W.mats.ids.has('ent_jewel')) return 'ent_jewel';
  if (!ctx.renderer?.createShader || !W.mats.buf) return null;
  try {
    const sh = await ctx.renderer.createShader({ name: 'halls_ent_jewel', code: COMMON_WGSL, vertex: 'fn customVertex(v: ptr<function, VertexData>) {}', surface: 'fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {}', shade: GEM_S, bindings: [{ type: 'storage', resource: W.mats.buf }] });
    W.mats.ids.set('ent_jewel', ctx.materials.register('halls_ent_jewel', { shader: sh, interior: true, castShadow: false, color: [1, 1, 1], roughness: 0.1 }));
    return 'ent_jewel';
  } catch (e) { console.warn('[halls] jewel shader failed', e); return null; }
}
const START = { gryffindor: 0.62, slytherin: 0.74, ravenclaw: 0.55, hufflepuff: 0.4 };

export const toFill = (v) => { v = +v; if (!isFinite(v)) return 0; return clamp(v > 1 ? v / 500 : v, 0, 1); };

/** One faceted gem around c, axis n. */
function gem(k, c, n, r, R, val) {
  const ref = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  let X = v3.norm(v3.cross(n, ref)), Z = v3.cross(n, X);
  const rot = R() * TAU, cs = Math.cos(rot), sn = Math.sin(rot);
  [X, Z] = [v3.add(v3.scale(X, cs), v3.scale(Z, sn)), v3.add(v3.scale(Z, cs), v3.scale(X, -sn))];
  const sides = 6, ring = [], tab = [], el = 0.8 + R() * 0.5;
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * TAU, d = v3.add(v3.scale(X, Math.cos(a) * el), v3.scale(Z, Math.sin(a)));
    ring.push(v3.mad(c, d, r)); tab.push(v3.mad(v3.mad(c, d, r * 0.5), n, r * 0.5));
  }
  const bot = v3.mad(c, n, -r * 0.6);
  k.c(val);
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides, o = v3.sub(ring[i], c);
    k.user(R(), 0); k.face(ring[i], ring[j], tab[j], tab[i], v3.add(o, v3.scale(n, r)));
    k.user(R(), 0); k.face(ring[i], ring[j], bot, null, v3.sub(o, v3.scale(n, r)));
  }
  k.user(R(), 0);
  k.face(tab[0], tab[1], tab[2], tab[3], n); k.face(tab[0], tab[3], tab[4], tab[5], n);
}

const loY = (f) => Y0 + 0.03 + f * GH * FILL_LO;
const loR = (y) => prof(clamp((y - Y0) / GH, 0, 1)) - 0.035;
const hiY = (f) => YN + 0.06 + f * GH * FILL_HI;
const hiR = (y) => Math.max(0.02, prof(clamp(1 - (y - YN) / GH, 0, 1)) - 0.035);

function gemKit(custom) {
  const k = new Kit(30000), R = rng('ent_gems');
  const core = (v) => { k.m(custom || 'ent_gemcore', v); k.user(0, 1); };
  const stone = () => k.m(custom || 'ent_gem');
  const bands = (yF, rF, b0) => {
    for (let b = 0; b < NB; b++) {
      k.bone(b0 + b);
      const ya = yF(b / NB), yb = yF((b + 1) / NB), ra = Math.max(0.01, rF(ya) - 0.03), rb = Math.max(0.01, rF(yb) - 0.03);
      core(custom ? 0.55 : 0.3);
      k.lathe2(0, 0, 0, [[ra, ya], [rb, yb]], { seg: 20, fixed: true });
      stone();
      const rm = (ra + rb) / 2 + 0.02, n = Math.max(3, Math.round((TAU * rm) / 0.09));
      for (let i = 0; i < n; i++) {
        const a = ((i + R() * 0.8) / n) * TAU, y = lerp(ya, yb, R()), r = Math.max(0.015, rF(y) - 0.015);
        const g = Math.min(0.038 + R() * 0.024, r * 0.6);
        const slope = (rF(y + 0.02) - rF(y - 0.02)) / 0.04;
        const nrm = v3.norm([Math.cos(a) + R.range(-0.6, 0.6), -slope + R.range(-0.6, 0.6), Math.sin(a) + R.range(-0.6, 0.6)]);
        gem(k, [Math.cos(a) * r, y, Math.sin(a) * r], nrm, g, R, 0.55 + R() * 0.45);
      }
    }
  };
  bands(loY, loR, 0);
  bands(hiY, hiR, NB);
  const cap = (bone, hgt) => {
    k.bone(bone);
    const H = (q) => hgt * Math.pow(Math.max(0, 1 - q), 1.2);
    core(custom ? 0.6 : 0.4);
    k.lathe2(0, 0, 0, [[1.0, -0.25], [1.0, 0], [0.7, H(0.7)], [0.4, H(0.4)], [0.15, H(0.15)], [0, H(0)]], { seg: 20, fixed: true });
    stone();
    for (let i = 0; i < 110; i++) {
      const q = Math.sqrt(R()) * 0.97, a = R() * TAU;
      const nrm = v3.norm([Math.cos(a) * hgt * 1.5 + R.range(-0.7, 0.7), 1, Math.sin(a) * hgt * 1.5 + R.range(-0.7, 0.7)]);
      gem(k, [Math.cos(a) * q, H(q) + 0.02, Math.sin(a) * q], nrm, 0.085 + R() * 0.045, R, 0.6 + R() * 0.4);
    }
  };
  cap(NB * 2, 0.42);
  cap(NB * 2 + 1, -0.3);
  k.bone(NB * 2 + 2); stone();
  for (let i = 0; i < 26; i++) gem(k, [R.range(-0.02, 0.02), -R(), R.range(-0.02, 0.02)], v3.norm([R() - 0.5, R() - 0.5, R() - 0.5]), 0.022, R, 1);
  k.bone(null); k.user(0, 0);
  return k;
}

const HID = new Float32Array(16);
const scl = (s, y, sy = s) => new Float32Array([s, 0, 0, 0, 0, sy, 0, 0, 0, 0, s, 0, 0, y, 0, 1]);

/** Frame, plinth and glass in the hourglass frame (origin on floor, +z front). */
function body(k, g, house) {
  const metal = METAL[house], wood = WOOD[house], C = HCOL[house];
  // stone plinth
  k.m('ent_trim', 0.85);
  const oct = (r, y0, y1, bev = 0.03) => k.prism(Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * TAU + PI / 8; return [Math.cos(a) * r, Math.sin(a) * r]; }), y0, y1, { bevel: bev });
  oct(1.12, 0, 0.22); oct(1.02, 0.22, 0.32, 0.02);
  k.m('marble_dark', 0.9); oct(0.92, 0.32, 0.86, 0.01);
  k.m('ent_trim', 0.85); oct(1.0, 0.86, 0.94, 0.02); oct(1.08, 0.94, 1.06, 0.03);
  // crest shield on the plinth
  k.tf(0, 0.6, 0.855, 0, () => P.shield(k, 0.85, 'art_crest_' + house, { rim: metal }));
  for (const s of [-1, 1]) k.tf(Math.sin(s * PI / 4) * 0.85, 0.59, Math.cos(s * PI / 4) * 0.85, (s * PI) / 4, () => { k.m(metal); rosette(k, 0, 0, 0, 0.14, 8); });

  // base plate
  k.m(wood);
  k.lathe2(0, 1.06, 0, [[0.98, 0], [1.0, 0.04], [1.0, 0.12], [0.95, 0.16], [0.9, 0.2], [0, 0.2]], { seg: 32, crease: 50 });
  k.m(metal); k.torus(0, 1.14, 0, 1.0, 0.025, 40, 6);
  k.lathe2(0, 1.25, 0, [[0.5, 0], [0.46, 0.05], [0.42, 0.12], [0.47, 0.16], [0.44, 0.17]], { seg: 32, mod: (a, t, i) => (i > 1 ? 1 + 0.05 * Math.cos(a * 16) : 1) });
  // crown plate
  k.m(wood);
  k.lathe2(0, YT - 0.01, 0, [[0, 0], [0.9, 0], [0.95, 0.04], [1.0, 0.08], [1.0, 0.16], [0.96, 0.2], [0.7, 0.24], [0, 0.26]], { seg: 32, crease: 50 });
  k.m(metal); k.torus(0, YT + 0.11, 0, 1.0, 0.025, 40, 6);
  k.lathe2(0, YT, 0, [[0.44, -0.17], [0.47, -0.16], [0.42, -0.12], [0.46, -0.05], [0.5, 0]], { seg: 32, mod: (a, t, i) => (i < 3 ? 1 + 0.05 * Math.cos(a * 16) : 1) });
  k.lathe2(0, YT + 0.24, 0, [[0.55, 0], [0.5, 0.06], [0.36, 0.12], [0.3, 0.22], [0.14, 0.32], [0.08, 0.4], [0.13, 0.46], [0.06, 0.52], [0.04, 0.6]], { seg: 20, crease: 60 });
  k.m('ent_gem', jewel(house)); k.lathe2(0, YT + 0.8, 0, [[0, 0], [0.1, 0.1], [0.1, 0.14], [0, 0.34]], { seg: 8, flat: true, fixed: true });
  // crown spikes
  k.m(metal);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; k.turn(Math.cos(a) * 0.9, YT + 0.2, Math.sin(a) * 0.9, 0.035, i % 2 ? 0.14 : 0.24, TURN.finial, 6); }

  // four twisted columns, set diagonally so the front stays open
  for (let i = 0; i < 4; i++) {
    const a = PI / 4 + (i * PI) / 2, x = Math.cos(a) * 0.82, z = Math.sin(a) * 0.82, h = YT - Y0;
    k.m(metal);
    const end = [[0.11, 0], [0.11, 0.06], [0.08, 0.1], [0.09, 0.14], [0.055, 0.2], [0.07, 0.3], [0.05, 0.4]];
    k.lathe2(x, Y0, z, end, { seg: 12 });
    k.lathe2(x, YT, z, end.map(([r, y]) => [r, -y]).reverse(), { seg: 12 });
    k.lathe2(x, YN - 0.2, z, [[0.05, 0], [0.08, 0.08], [0.06, 0.12], [0.1, 0.2], [0.06, 0.28], [0.08, 0.32], [0.05, 0.4]], { seg: 12 });
    k.m(wood);
    for (const [ya, yb] of [[Y0 + 0.4, YN - 0.2], [YN + 0.2, YT - 0.4]]) {
      const n = 14; k.lathe2(x, ya, z, Array.from({ length: n + 1 }, (_, j) => [0.05, ((yb - ya) * j) / n]), { seg: 9, crease: 85, mod: (q, t) => 1 + 0.22 * Math.sin(q * 3 + t * 22) });
    }
    // brace to the waist
    k.m(metal);
    k.pipe(bez([x, YN, z], [x * 0.6, YN - 0.12, z * 0.6], [x * 0.3, YN + 0.1, z * 0.3], [x * 0.12, YN, z * 0.12], 8), 0.018, 5);
  }
  // waist collar
  k.m(metal);
  k.lathe2(0, YN - 0.12, 0, [[0.1, 0], [0.13, 0.03], [0.11, 0.06], [0.15, 0.12], [0.11, 0.18], [0.13, 0.21], [0.1, 0.24]], { seg: 16 });
  // filigree claws hugging the bulbs
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + PI / 6 + PI / 2 * 0, c = Math.cos(a + PI / 2 + PI / 6), d = Math.sin(a + PI / 2 + PI / 6);
    const lo = [], hi = [];
    for (let j = 0; j <= 8; j++) { const t = 0.04 + (j / 8) * 0.3, r = prof(t) + 0.02; lo.push([c * r, Y0 + t * GH, d * r]); hi.push([c * r, YT - t * GH, d * r]); }
    k.pipe(lo, (t) => 0.022 * (1 - t * 0.8), 5); k.pipe(hi, (t) => 0.022 * (1 - t * 0.8), 5);
  }
  // measuring scale on the front
  for (let i = 1; i <= 5; i++) {
    const y = loY(i / 5), r = prof((y - Y0) / GH) + 0.012;
    k.lathe2(0, y - 0.006, 0, [[r, 0], [r + 0.006, 0.006], [r, 0.012]], { seg: 6, fixed: true, arc: 0.22, phase: PI / 2 - 0.11 });
  }
  // glass
  g.m('ent_glass');
  const pr = [];
  for (let i = 0; i <= 18; i++) { const t = i / 18; pr.push([prof(t), t * GH]); }
  for (let i = 1; i <= 18; i++) { const t = 1 - i / 18; pr.push([prof(t), GH * 2 - t * GH]); }
  g.lathe2(0, Y0, 0, pr, { seg: 36, fixed: true, crease: 80 });
}

export const NICHE = { w: 2.7, h: 7.0, depth: 1.4, front: 0.7, jw: 0.3 };
export const PITCH = NICHE.w + 0.55;

/** Niche cut into the wall. Frame on the wall plane, +z into room. */
export function nicheOutline() { return archN(NICHE.w, NICHE.h, 'round', 0, 24); }
function niche(k, house) {
  const { w, h, depth, front } = NICHE, C = HCOL[house], out = nicheOutline(), s = springOf(out);
  const z0 = -depth * 0.5, dd = depth * 0.5;
  k.m('ent_stone2', 0.55);
  k.reveal(out, front, out, z0, { aoA: 0.9, aoB: 0.6 });
  const apse = (u, v, inset = 0) => {
    const a = (u * 2 - 1) * PI * 0.5; let y, sc = 1;
    if (v < 0.5) y = (v / 0.5) * s; else { const b = ((v - 0.5) / 0.5) * PI * 0.5; y = s + Math.sin(b) * (w / 2 - inset); sc = Math.cos(b); }
    return [Math.sin(a) * (w / 2 - inset) * sc, y, z0 - Math.cos(a) * (dd - inset) * sc];
  };
  k.surf(16, 4, (u, v) => apse(u, v * 0.5, -0.02), { face: (p) => [-p[0], 0, 1], uv: [4, 5] });
  // velvet-lined apse
  const vc = P.tint(C.a).map((c) => c * 0.22);
  k.m('velvet', vc);
  k.surf(40, 6, (u, v) => apse(u, v * 0.5, 0.03 + 0.025 * Math.sin(u * 80)), { face: (p) => [-p[0], 0, 1], uv: [4, 5], pen: (u, v) => k.occ(0.6 + 0.3 * Math.sin(u * 80) * 0.5 + 0.1) });
  k.m('paint', [0.05, 0.06, 0.1]);
  k.surf(20, 8, (u, v) => apse(u, 0.5 + v * 0.5), { face: (p) => [-p[0], -0.5, 1], uv: [4, 2], pen: () => k.occ(0.7) });
  k.m('gold_old', 0.8);
  for (let i = 1; i < 8; i++) k.pipe(Array.from({ length: 9 }, (_, j) => apse(i / 8, 0.5 + (j / 8) * 0.48, 0.02)), 0.022, 4);
  k.pipe(Array.from({ length: 17 }, (_, j) => apse(j / 16, 0.5, 0.05)), 0.04, 5);
  k.m('ent_flag2'); k.rectXZ(-w / 2, -depth, w / 2, front, 0.004);
  k.m('ent_trim');
  voussoirs(k, headOf(out), 0.26, front - 0.05, front + 0.1, { alt: 'ent_trim2', key: true });
  k.archMould(offset2(headOf(out), 0.27), PROF.roll(1.1), front);
  k.archMould(offset2(out, -0.0), [[0, -0.1], [0, 0.03], [0.04, 0.06], [0.08, 0.03], [0.08, 0]], front + 0.06);
}

/** Shared aedicule around a row of niches centred at xs (wall-local). */
function aedicule(k, xs) {
  const { w, h, front } = NICHE, out = nicheOutline(), s = springOf(out);
  const x0 = Math.min(...xs) - w / 2 - 0.45, x1 = Math.max(...xs) + w / 2 + 0.45, top = h + 0.5;
  k.m('ent_stone2');
  k.wall(x0, 0, x1, top, xs.map((x) => ({ pts: out.map(([a, b]) => [a + x, b || -0.01]) })), { z: front, step: 1 });
  k.rectZY(0, 0, front, top, x0, -1); k.rectZY(0, 0, front, top, x1, 1);
  const sorted = xs.slice().sort((a, b) => a - b), piers = [x0 + 0.22];
  for (let i = 0; i < sorted.length - 1; i++) piers.push((sorted[i] + sorted[i + 1]) / 2);
  piers.push(x1 - 0.22);
  k.m('ent_trim');
  for (const x of piers) {
    k.rb(x, 0.3, front / 2 + 0.12, 0.56, 0.6, front + 0.26, 0.03, 1, 'zy');
    k.rb(x, 0.65, front + 0.1, 0.5, 0.1, 0.3, 0.02);
    shaft(k, x, 0.7, s - 0.08, front + 0.1, 0.14, { shaftMat: 'purbeck', rings: [0.5], seg: 12 });
    k.rb(x, s, front / 2 + 0.14, 0.6, 0.16, front + 0.3, 0.03, 1, 'z');
    if (x > x0 + 0.3 && x < x1 - 0.3) { k.m('gold_old'); rosette(k, x, h - 0.1, front, 0.24, 10); k.m('ent_trim'); }
    else rosette(k, x + (x < 0 ? 0.08 : -0.08), h + 0.05, front, 0.16, 8);
  }
  k.m('ent_trim');
  k.courseAlong([[x0, top - 0.05, 0], [x0, top - 0.05, front], [x1, top - 0.05, front], [x1, top - 0.05, 0]], PROF.cornice(1.0), { side: 1 });
  k.rectXZ(x0 - 0.2, 0, x1 + 0.2, front + 0.2, top + 0.3);
  // sloping weathering back to the wall
  k.m('ent_stone2', 0.8);
  k.face([x0 - 0.1, top + 0.3, front + 0.1], [x1 + 0.1, top + 0.3, front + 0.1], [x1 + 0.1, top + 0.62, 0], [x0 - 0.1, top + 0.62, 0], [0, 1, 0.5]);
  for (const [x, s] of [[x0 - 0.1, -1], [x1 + 0.1, 1]]) k.face([x, top + 0.3, 0], [x, top + 0.3, front + 0.1], [x, top + 0.62, 0], null, [s, 0, 0]);
  // dentils under the cornice
  k.m('ent_trim', 0.85);
  for (let x = x0 + 0.15; x < x1 - 0.1; x += 0.24) k.bx(x, top - 0.1, front + 0.04, 0.12, 0.1, 0.08, 'zY');
  return top + 0.37;
}

export async function buildHourglasses(room, W, places) {
  const ctx = room.ctx;
  W.hourglasses ||= [];
  if (!W.api.setHousePoints) W.api.setHousePoints = (house, v, o) => {
    if (house && typeof house === 'object') { for (const [h, x] of Object.entries(house)) W.api.setHousePoints(h, x, v); return; }
    let r; for (const g of W.hourglasses) if (g.house === house || g.house === String(house).toLowerCase()) { const q = g.set(v, o); r ??= q; }
    return r;
  };
  if (!W.api.getHousePoints) W.api.getHousePoints = (house) => { const all = {}; for (const g of W.hourglasses) all[g.house] ??= g.get ? g.get() : g.target; return house ? all[String(house).toLowerCase()] : all; };

  const custom = await warmGems(W);
  const gk = gemKit(custom);
  const mesh = ctx.scene.createMesh(gk, { name: 'halls.ent_gems' });
  W.stats.tris += gk.triangleCount; W.stats.verts += gk.vcount;
  const NBN = NB * 2 + 3;
  const bones = ctx.scene.allocBones(NBN * places.length);
  const glass = room.kit('ent_glass'); room.kitCfg.ent_glass = { tier: 0, shadow: false, opts: { shelter: false } };
  const list = [];
  const insts = places.map((pl) => {
    const yaw = pl.yaw, off = -0.2;
    const x = pl.x + Math.sin(yaw) * off, z = pl.z + Math.cos(yaw) * off;
    pl.cx = x; pl.cz = z;
    const c = jewel(pl.house);
    return { position: room.W(x, 0, z), rotation: yaw + room.yaw, scale: SC, color: custom ? [1, 1, 1, 1] : [c[0], c[1], c[2], 1], params: [c[0], c[1], c[2], GAIN[pl.house]] };
  });
  const batch = ctx.scene.addInstances(mesh, { name: 'halls.ent_gems', instances: insts, bones, bonesPerInstance: NBN, layers: 'interior', castShadow: false, lightGroup: room.gid, shelter: false, boundsPadding: 0.5 });
  room.addBatch(batch, 0);

  // group niches sharing a wall
  const groups = new Map();
  for (const pl of places) { const key = pl.yaw.toFixed(2); if (!groups.has(key)) groups.set(key, []); groups.get(key).push(pl); }
  for (const g of groups.values()) {
    const yaw = g[0].yaw, cx = g.reduce((a, p) => a + p.x, 0) / g.length, cz = g.reduce((a, p) => a + p.z, 0) / g.length;
    const tx = Math.cos(yaw), tz = -Math.sin(yaw);
    let top; room.k.tf(cx, 0, cz, yaw, (k) => { top = aedicule(k, g.map((p) => (p.x - cx) * tx + (p.z - cz) * tz)); });
    for (const p of g) p.top = top;
  }
  places.forEach((pl, i) => {
    const { house, x, z, yaw, cx, cz } = pl, C = HCOL[house];
    room.k.tf(x, 0, z, yaw, (k) => niche(k, house));
    room.f.tf(cx, 0, cz, yaw, (k) => glass.tf(cx, 0, cz, yaw, (g) => body(k, g, house), SC), SC);
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    room.col(cx, 0, cz, PITCH + 0.2, 4, 2.2, yaw);
    room.reserve(cx, cz, 1.8);

    const J = jewel(house), lc = J.map((c) => 0.08 + c * 0.92);
    const light = room.light(cx + fx * 1.3, 2.3, cz + fz * 1.3, { i: 9, r: 7, color: lc, flicker: 0.03, size: 0.6, mode: 'always', vol: 0.4 });
    const halo = room.fx('halo', cx + fx * 0.4, 2.2, cz + fz * 0.4, 3.4, 3.4, { color: J.map((c) => c * 0.06), flag: 1 });
    const halo2 = room.fx('halo', cx + fx * 0.4, (YN + 0.7) * SC, cz + fz * 0.4, 2.8, 2.8, { color: J.map((c) => c * 0.05), flag: 1 });

    const I = m4.create();
    const twin = W.hourglasses.find((g) => g.house === house), v0 = twin ? toFill(twin.get ? twin.get() : twin.target) : START[house];
    const G = { house, value: v0, target: v0, pos: room.W(cx, 2.5, cz) };
    const apply = (v, flowing) => {
      const o = i * NBN;
      const nl = Math.floor(v * NB + 1e-4), u = 1 - v, nh = Math.floor(u * NB + 1e-4);
      for (let b = 0; b < NB; b++) { bones.set(o + b, b < nl ? I : HID); bones.set(o + NB + b, b < nh ? I : HID); }
      if (v > 0.004) { const y = loY(Math.max(v, 0.03)), r = loR(y); bones.set(o + NB * 2, scl(r, y, r * Math.min(1, 0.4 + v * 3))); } else bones.set(o + NB * 2, HID);
      if (u > 0.01) { const y = hiY(Math.max(u, 0.04)), r = hiR(y); bones.set(o + NB * 2 + 1, scl(r, y, Math.min(r, (y - YN) * 1.5))); } else bones.set(o + NB * 2 + 1, HID);
      if (flowing) { const y = loY(v) + 0.15; bones.set(o + NB * 2 + 2, scl(1, YN, Math.max(0.05, YN - y))); } else bones.set(o + NB * 2 + 2, HID);
      light.k = 0.45 + 0.75 * v;
      light.p[1] = room.y + lerp(1.7, 2.6, v);
      halo.i = 0.3 + v; halo2.i = 0.2 + u;
      if (halo.batch) { room.setFx(halo, true); room.setFx(halo2, true); }
    };
    G.set = (v, o) => {
      if (!isFinite(+v)) return G.target;
      G.target = toFill(v);
      if (o?.instant || ctx.isCapture || ctx.clock?.frozen || !room.visible) { G.value = G.target; apply(G.value, false); }
      return G.target;
    };
    G.get = () => G.target;
    G.apply = apply;
    apply(G.value, false);
    W.hourglasses.push(G); list.push(G);
    const name = house[0].toUpperCase() + house.slice(1);
    room.item({ kind: 'prop', position: room.W(cx + fx * 0.8, 1.8, cz + fz * 0.8), radius: 1.0, state: { house, get points() { return Math.round(G.target * 500); } }, tags: ['hourglass', house], prompt: `查看学院分 ${name} points`,
      actions: { use: () => { ctx.events.emit('audio:play', { name: 'magic_chime', position: G.pos, volume: 0.5 }); ctx.events.emit('fx:burst', { kind: 'sparkle', position: G.pos, color: C.gem }); return Math.round(G.target * 500); } } });
  });

  room.updaters.push((dt, t, jump) => {
    for (const G of list) {
      if (G.value === G.target) continue;
      const d = G.target - G.value, st = Math.max(0.08, Math.abs(d) * 1.5) * dt;
      if (Math.abs(d) <= st || (jump && dt === 0 && ctx.isCapture)) { G.value = G.target; G.apply(G.value, false); }
      else if (dt > 0) { G.value += Math.sign(d) * st; G.apply(G.value, d > 0); }
    }
  });
  if (!W.hourglasses.some((g) => !list.includes(g))) for (const G of list) ctx.control?.('ent_points_' + G.house, { type: 'range', label: `${G.house} points`, min: 0, max: 500, step: 5, get: () => Math.round(G.target * 500), set: (v) => W.api.setHousePoints(G.house, +v / 500) });
  return list;
}
