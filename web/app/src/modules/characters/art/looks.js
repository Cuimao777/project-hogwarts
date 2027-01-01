// Appearance -> part lists, palette and body parameters.
import { makeRng, srgb, mix, clamp, sat, lerp3, mul } from './util.js';
import { S, NSLOTS, HEIGHT } from './rig.js';
import { dressStaff } from './staff.js';

const C = srgb;
const sc = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const jit = (c, R, a = 0.12) => { const k = 1 + R.sym() * a; return [c[0] * k * (1 + R.sym() * a * 0.4), c[1] * k, c[2] * k * (1 + R.sym() * a * 0.4)]; };

export const HOUSE_COL = {
  gryffindor: { a: C('#741d1a'), b: C('#b08a3a'), metal: C('#c9a04a') },
  slytherin: { a: C('#1f4530'), b: C('#9a9e9c'), metal: C('#c4c8cc') },
  ravenclaw: { a: C('#263a66'), b: C('#96703f'), metal: C('#b08050') },
  hufflepuff: { a: C('#c48a22'), b: C('#26211d'), metal: C('#c9a04a') },
  none: { a: C('#4a4440'), b: C('#8a8070'), metal: C('#b0a080') },
};

// skin ramp in sRGB, interpolated perceptually
const SKIN = ['#e2b498', '#d8a888', '#cc9674', '#bd8663', '#a36d4c', '#86543a', '#6a402a', '#4f3021'].map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
export function skinColor(t) {
  const f = sat(t) * (SKIN.length - 1), i = Math.min(SKIN.length - 2, Math.floor(f));
  return lerp3(SKIN[i], SKIN[i + 1], f - i).map(lin);
}
export const HAIR_COL = ['#1e1a18', '#35271e', '#573d2c', '#643828', '#8f5634', '#806c50', '#ab9672', '#8e8b88', '#cfcbc4'].map(C);

const HAIR_M = ['crop', 'sidepart', 'messy', 'curly', 'quiff', 'slick', 'curtains', 'shaggy', 'buzz', 'messy'];
const HAIR_F = ['long', 'bob', 'ponytail', 'braid', 'bun', 'wavy', 'curlylong', 'halfup', 'pixie', 'lob'];

export const OUTFIT_IDS = { school: 0, quidditch: 1, winter: 2, summer: 3 };

function newLook() {
  const pal = [];
  for (let i = 0; i < NSLOTS; i++) pal.push({ a: [0.2, 0.2, 0.2], b: [0.1, 0.1, 0.1], pat: 0, prm: 0.5 });
  return { pal, outfits: [[], [], [], []], girth: 0, belly: 0, skirtLen: 1, flare: 0, face: [0, 0, 0, 0], faceIdx: 0, flags: 0,
    trim: [0, 0], hatY: 0, snow: 1, stripe: 1, grey: 0, dirt: 0, scale: 1, headScale: 1, headW: 1, handScale: 1, shoulderW: 0,
    stoop: 0, lean: 0, idleStyle: -1, tendStyle: -1, clothK: 1, hairFront: 0.05, robeLong: false, outfitOver: [null, null, null, null] };
}
const set = (L, slot, a, b, pat = 0, prm = 0.5) => { const p = L.pal[slot]; p.a = a; p.b = b || sc(a, 0.6); p.pat = pat; p.prm = prm; };

export function makeLook(ap = {}) {
  const seed = (ap.seed ?? 1) >>> 0;
  const R = makeRng(seed ^ 0x51ed);
  const L = newLook();
  const arch = ap.archetype || 'student';
  const student = arch === 'student';
  const fem = ap.sex === 'f' ? 1 : ap.sex === 'm' ? 0 : (R() < 0.5 ? 1 : 0);
  const age = ap.age ?? (student ? 14 : 50);
  const height = ap.height || (student ? 1.45 + (age - 11) * 0.045 : arch === 'gamekeeper' ? 2.5 : 1.72);
  const build = ap.build ?? 0.5;
  const skinT = ap.skin ?? R();
  Object.assign(L, { seed, fem, age, arch, student, height });
  L.scale = height / HEIGHT;
  const sx = fem ? 'f' : 'm';
  L.sx = sx;

  // proportions
  const young = student ? sat((16 - age) / 5) : 0;
  L.headScale = 1 + young * 0.13 + (fem ? 0.0 : 0.0) + R.sym() * 0.015;
  // keep total height: shrink body slightly to compensate bigger head
  L.scale = height / (HEIGHT + (L.headScale - 1) * 0.19);
  L.girth = (build - 0.5) * 1.5 - young * 0.15;
  L.belly = sat((build - 0.7) / 0.3) * (student ? 0.35 : 0.6);
  L.shoulderW = (fem ? -0.012 : 0.004) - young * 0.008;
  L.handScale = 1 + young * 0.03;

  // skin & face
  let skin = skinColor(skinT);
  const warm = R.sym() * 0.05; skin = [skin[0] * (1 + warm), skin[1], skin[2] * (1 - warm)];
  set(L, S.skin, skin); set(L, S.hands, skin);
  const fv = ap.face ?? R.int(8);
  const FR = makeRng(fv * 977 + fem * 31 + 5);
  L.face = [FR.sym(), FR.sym(), FR.sym(), FR.sym()].map((x) => x * 0.8 + R.sym() * 0.3);
  L.face[0] += (build - 0.5) * 1.2; L.face[3] += (build - 0.5) * 1.2 + young * 0.6; L.face[1] -= young * 0.5; L.face[2] -= young * 0.4;
  if (student) { L.face[1] = L.face[1] * 0.7 - (fem ? 0.45 : 0.35); L.face[2] = L.face[2] * 0.7 - (fem ? 0.3 : 0.15); L.face[3] += 0.25; L.face[0] += fem ? 0.15 : 0.2; }
  L.headW = 1 + FR.sym() * 0.035 + (build - 0.5) * 0.04;
  L.faceIdx = age > 38 ? 8 + fem * 2 + (fv & 1) : fem * 4 + (fv & 3);
  if (age <= 38 && fv >= 4) L.faceIdx = fem * 4 + ((fv + 1 + (seed & 1)) & 3);

  // hair
  let hc = ap.hairColor ?? R.int(7);
  let hair = jit(HAIR_COL[clamp(hc | 0, 0, 8)], R, 0.15);
  set(L, S.hair, hair);
  set(L, S.brow, sc(lerp3(hair, [0.03, 0.02, 0.015], hc >= 7 ? 0.45 : 0.35), hc >= 5 && hc < 7 ? 0.55 : 0.8));
  if (age > 40 && hc < 7) L.grey = sat((age - 40) / 40) * 0.6;
  const hsI = Math.abs((ap.hairStyle ?? R.int(10)) | 0) % 10;
  let style = (fem ? HAIR_F : HAIR_M)[hsI];
  if (!fem && hsI === 9) style = skinT > 0.55 ? 'afro' : 'crop';
  if (!fem && skinT > 0.7 && (style === 'slick' || style === 'curtains' || style === 'sidepart')) style = ['afro', 'buzz', 'curly'][hsI % 3];
  if (fem && hsI === 3 && R() < 0.4) style = 'braids2';
  L.hairStyle = style;
  if (ap.hero && fem) {
    L.hairStyle = 'reader'; L.face = [0.05, -0.6, -0.55, 0.6]; L.faceIdx = 6; L.headW = 1.0; L.hairFront = 0.12;
    if (hc === 3) { hair = C('#7a3f24'); set(L, S.hair, hair); set(L, S.brow, sc(hair, 0.6)); }
  }

  const house = HOUSE_COL[ap.house] || HOUSE_COL.none;
  L.house = house;
  set(L, S.metal, house.metal, null, 0, 0.3);

  const ctx = { ap, R, L, fem, sx, age, build, house, set: (...a) => set(L, ...a), student };
  if (student) studentLook(ctx); else dressStaff(ctx, common);
  if (ap.hairOverride) L.outfits = L.outfits.map((l) => [...l.filter((n) => !n.startsWith('hair_')), 'hair_' + ap.hairOverride]);
  return L;
}

function common(c, extra = {}) {
  const { L, ap, sx, fem } = c;
  const parts = ['head_' + sx, 'hands_' + sx];
  const hs = extra.hair ?? L.hairStyle;
  if (hs && hs !== 'none') parts.push('hair_' + hs);
  const beard = extra.beard !== undefined ? extra.beard : (!fem && ap.beard ? [null, 'short', 'medium', 'long'][clamp(ap.beard | 0, 0, 3)] : null);
  if (beard) parts.push('beard_' + beard);
  if (extra.glasses ?? ap.glasses) parts.push('glasses_' + (extra.glassKind || (c.R() < 0.6 ? 'round' : 'square')));
  L.robeLong = !!extra.long;
  return parts;
}

function studentLook(c) {
  const { ap, R, L, fem, sx, house, set } = c;
  const base = common(c);
  const robe = jit(C(R.pick(['#2e2d32', '#323136', '#2b2c32', '#343234', '#2d2e31'])), R, 0.12);
  const ha = jit(house.a, R, 0.08), hb = house.b;
  const huff = ap.house === 'hufflepuff';
  set(S.outer, robe, sc(robe, 1.3), 0, 0.5);
  set(S.lining, sc(ha, huff ? 0.62 : 0.8), hb);
  set(S.trim, huff ? ha : lerp3(ha, hb, 0.0), hb, 0, 0.1);
  set(S.scarfA, ha, hb); set(S.scarfB, hb, ha);
  set(S.accent, huff ? ha : ha, hb);
  const jumper = jit(C(R.pick(['#55545a', '#4c4b50', '#5e5c60', '#3a3a40', '#46454a'])), R, 0.08);
  set(S.top, jumper, huff ? ha : lerp3(ha, hb, R() < 0.3 ? 1 : 0));
  set(S.shirt, jit(C('#c8c4bb'), R, 0.04));
  const skirt = (fem && R() < 0.8) || !!ap.hero && !!fem;
  set(S.bottom, jit(C(skirt ? '#3b3a3f' : R.pick(['#34343a', '#2e2e33', '#3d3c40'])), R, 0.1), skirt ? sc(ha, 0.45) : null, skirt && R() < 0.25 ? 4 : 0);
  set(S.legs, C(R.pick(['#2a2a2e', '#3a3a3e', '#232326', '#4a4a4e'])));
  set(S.shoes, C(R.pick(['#1c1816', '#231a15', '#2e2019', '#18181a'])));
  set(S.hat, ha, hb);
  set(S.extra, C('#4a3020')); set(S.extra2, C('#b8ab90'));
  L.stripe = R.range(0.8, 1.25);
  if (R() < 0.5) L.flags |= 2;
  L.trim = [0.0, 0.0];
  L.skirtLen = R.range(0.93, 1.02);

  const legs = skirt ? 'skirt_f' : 'trousers_' + sx;
  const vest = R() < 0.18 && !ap.hero;
  const top = vest ? 'waistcoat' : 'jumper';
  const scarf = (R() < 0.3 && !ap.hero ? 'scarfB_' : 'scarf_') + sx;
  const badge = ap.badge ? ['badge_' + sx] : [];
  const hat = ap.hat ? ['hat_school'] : [];

  L.outfits[0] = [...base, top + 'C_' + sx, legs + 'C', 'robe_' + sx, ...(ap.scarf ? [scarf] : []), ...badge, ...hat];
  if (ap.hat) L.outfitOver[0] = { hatY: 0.06 };
  // quidditch
  L.outfits[1] = [...base, 'quid_' + sx, 'quidRobe_' + sx];
  const jer = sc(lerp3(ha, C('#2a2826'), huff ? 0.55 : 0.35), 0.9);
  L.outfitOver[1] = { pal: { [S.outer]: [sc(ha, huff ? 0.8 : 1.0), hb, 0, 0.4], [S.lining]: [huff ? hb : sc(lerp3(ha, hb, 0.6), 0.75), ha], [S.trim]: [sc(hb, 0.85), ha, 0, 0.2], [S.top]: [jit(jer, R, 0.05), huff ? ha : sc(lerp3(hb, C('#b0a48a'), 0.3), 0.8)], [S.bottom]: [C('#8c8068')], [S.hands]: [C('#5a3a24')], [S.shoes]: [C('#3a261a')], [S.extra]: [C('#5c3c26'), hb] }, trim: [0.02, 0.03], skirtLen: 1, gloves: 1 };
  // winter
  const wr = R();
  const muffOK = ['long', 'wavy', 'bob', 'lob', 'halfup', 'crop', 'sidepart', 'pixie', 'buzz', 'ponytail', 'braid'].includes(L.hairStyle);
  const wHead = wr < 0.3 ? ['hat_beanie'] : wr < 0.45 ? [muffOK ? 'earmuffs' : 'hat_beanie'] : wr < 0.6 ? ['hoodUp_' + sx] : [];
  const hoodUp = wHead[0] && wHead[0].startsWith('hoodUp');
  L.outfits[2] = [...(hoodUp ? base.filter((p) => !p.startsWith('hair_')) : base), top + 'C_' + sx, (skirt ? 'skirtW_f' : 'trousersW_' + sx), (hoodUp ? 'cloakN_' : 'cloak_') + sx, 'scarfW_' + sx, ...wHead];
  L.outfitOver[2] = { pal: { [S.hands]: [R() < 0.5 ? C('#2c2a2c') : sc(ha, 0.8)], [S.outer]: [sc(jit(robe, R, 0.1), 1.05), sc(robe, 1.3), 0, 0.6], [S.extra]: [C(R.pick(['#4a4038', '#5a5048', '#3a3634', '#6a6058']))] }, hatY: wHead[0] === 'hat_beanie' ? 0.035 : 0, gloves: 1, trim: [0.012, 0.0] };
  // summer
  const sTop = R() < 0.6 ? 'shirt_' : R() < 0.6 ? 'waistcoat_' : 'jumper_';
  L.outfits[3] = [...base, sTop + sx, legs, ...(ap.badge ? ['badgeIn_' + sx] : [])];
  if (sTop === 'shirt_' && R() < 0.3) L.outfitOver[3] = { pal: { [S.shirt]: [C('#c9d3dc')] } };
}


