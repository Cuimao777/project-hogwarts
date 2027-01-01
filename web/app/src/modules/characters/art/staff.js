// Costume and colour schemes for staff archetypes.
import { srgb as C, mix, sat, clamp, lerp3 } from './util.js';
import { S } from './rig.js';
import { HATS } from './hats.js';

const sc = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const jit = (c, R, a = 0.1) => { const k = 1 + R.sym() * a; return [c[0] * k * (1 + R.sym() * a * 0.5), c[1] * k, c[2] * k * (1 + R.sym() * a * 0.5)]; };

// outer, lining, trim, inner, accent
const PAL = [
  ['#4a2c4e', '#8a6a9a', '#b89648', '#6a5478', '#c0a060'], // plum & gold
  ['#23344f', '#6a7c98', '#a8acb4', '#3e4c66', '#8090b0'], // midnight & silver
  ['#24443a', '#7a2e2a', '#b08c40', '#3a3a34', '#8a3030'], // bottle green & crimson
  ['#5a1f24', '#2e2a30', '#b89248', '#40343a', '#c09a50'], // burgundy
  ['#5a4630', '#a07c48', '#c0a060', '#7a6a50', '#6a3020'], // tobacco tweed
  ['#3c4048', '#5c6e80', '#9098a0', '#585c66', '#70404a'], // slate
  ['#1f4a50', '#b08a50', '#c8a458', '#58686a', '#a05030'], // teal & ochre
  ['#6a4a2a', '#4a5a34', '#a88848', '#8a7a60', '#506a38'], // russet & moss
].map((p) => p.map(C));
const GOLD = C('#c8a050'), SILVER = C('#c0c4c8'), BRASS = C('#b08c50');

export const SINGLE_SEX = { grand: 0, witch: 1, witch2: 1, gardener: 1, matron: 1, librarian: 1, keeper: 0, staffB: 1 };
const SINGLE = new Set(Object.keys(SINGLE_SEX));

export function dressStaff(c, common) {
  const { ap, R, L, fem, sx, age, build, set } = c;
  const arch = c.L.arch;
  const pi = Math.abs((ap.palette ?? R.int(8)) | 0) % 8;
  const [o, li, tr, inn, ac] = PAL[pi].map((q) => jit(q, R, 0.08));
  const hatI = Math.abs((ap.hat ?? 0) | 0) % 6;
  const hsI = Math.abs((ap.hairStyle ?? R.int(10)) | 0) % 10;
  let parts = [], ex = {};
  const wear = (name) => { parts.push(SINGLE.has(name) ? `c_${name}` : `c_${name}_${sx}`); };
  const hat = (name) => { if (!name) return; if (name === 'hood') { parts.push('hoodUp_' + sx); ex.hair = 'none'; return; } parts.push('hat_' + name); L.hatY = HATS[name].clip; };
  const HATLIST = [null, 'pointed', 'crooked', 'wide', 'cap', 'toque'];

  // defaults
  set(S.outer, o, sc(o, 1.4), 0, 0.5); set(S.lining, li); set(S.trim, tr, sc(tr, 0.6), 0, 0.6);
  set(S.top, inn, tr); set(S.shirt, C('#cfc8b8')); set(S.accent, ac, tr);
  set(S.bottom, C('#3a3634')); set(S.legs, C('#34302e')); set(S.shoes, C(R.pick(['#2a1e18', '#1e1a18', '#3e2a1c'])));
  set(S.scarfA, ac, tr); set(S.scarfB, tr, ac); set(S.hat, sc(o, 0.95), li); set(S.extra, C('#4a3020'), tr); set(S.extra2, li, tr);
  set(S.metal, pi % 3 === 1 || pi === 5 ? SILVER : GOLD, null, 0, 0.3);
  L.trim = [0.025, 0.035]; L.idleStyle = -1;
  if (age > 70) L.stoop = 0.05 + R() * 0.06;
  const oldM = ['balding', 'crop', 'slick', 'sidepart', 'balding', 'shaggy', 'curly', 'buzz', 'slick', 'crop'];
  const oldF = ['bun', 'lowbun', 'bob', 'lob', 'braid', 'wavy', 'bun', 'halfup', 'pixie', 'curlylong'];
  ex.hair = (fem ? oldF : oldM)[hsI];
  if (!fem && ap.beard === 1 && R() < 0.4) ex.beard = R() < 0.5 ? 'moustache' : 'goatee';
  const fancy = (k = 0.5) => { const r = R(); if (r < k * 0.5) set(S.outer, o, sc(lerp3(o, tr, 0.45), 1), 5, 0.5); else if (r < k) set(S.outer, o, lerp3(o, tr, 0.7), 12, 0.5); else if (r < k + 0.15) set(S.outer, o, sc(o, 1.35), 1); };

  switch (arch) {
    case 'headmaster': {
      const P4 = [['#45355a', '#85789c', '#b09860', '#6e6484'], ['#5c2630', '#a88a60', '#b89c60', '#8e6452'], ['#2c3a5c', '#808ca8', '#b4b8c0', '#5c6888'], ['#3e5460', '#aa9e86', '#b09860', '#7e8a90']][pi % 4].map(C);
      set(S.outer, P4[0], lerp3(P4[0], P4[2], 0.6), pi % 2 ? 5 : 10, 0.5); set(S.lining, P4[1]); set(S.trim, P4[2], sc(P4[2], 0.55), 5, 0.6);
      set(S.top, P4[3], lerp3(P4[3], P4[2], 0.4), 5, 0.3); set(S.extra, sc(P4[2], 0.75), null); set(S.extra2, lerp3(P4[0], P4[1], 0.55), lerp3(P4[1], P4[2], 0.6), 5, 0.5); set(S.hat, P4[0], lerp3(P4[0], P4[2], 0.65), 10);
      wear('grand', false); ex = { hair: 'elder', beard: fem ? null : 'long', long: true, glasses: ap.glasses ?? true, glassKind: 'half' };
      hat(hatI === 2 ? 'crooked' : 'tall');
      L.trim = [0.03, 0.045]; L.flags |= 1; L.idleStyle = 1; L.stoop = 0.03; L.clothK = 1.1;
      if (ap.hairColor === undefined || ap.hairColor < 7) greyHair(c, 8);
      break;
    }
    case 'professor': {
      const kind = ['gown', 'frock', 'robe', 'gown', 'frock', 'robe', 'gown', fem ? 'witch' : 'frock'][(pi + (hsI % 3)) % 8];
      const k2 = ap.costume || kind;
      wear(k2);
      if (k2 === 'gown') { const d = lerp3(o, C('#26252a'), 0.6); set(S.outer, d, sc(d, 1.3)); set(S.extra2, sc(o, 1.3)); set(S.top, sc(inn, 0.8), tr); set(S.hat, d); L.trim = [0, 0.0]; ex.long = true; if (hatI) hat(HATLIST[hatI] === 'toque' ? 'mortar' : HATLIST[hatI]); L.idleStyle = R() < 0.5 ? 2 : -1; }
      else if (k2 === 'frock') { set(S.top, lerp3(li, inn, 0.4), tr, R() < 0.5 ? 4 : R() < 0.5 ? 5 : 0, 0.3); set(S.lining, sc(o, 0.6)); set(S.bottom, jit(C(R.pick(['#4a4640', '#3a3a40', '#5a5046'])), R), C('#77706a'), R() < 0.4 ? 3 : 0); set(S.trim, sc(o, 0.6), null, 0, 0); if (R() < 0.5) set(S.outer, lerp3(o, C('#5a5048'), 0.4), sc(o, 1.5), R() < 0.5 ? 4 : 1); L.trim = [0, 0.03]; if (hatI) hat(['', 'cap', 'wide', 'wide', 'cap', 'toque'][hatI]); }
      else if (k2 === 'robe') { fancy(0.7); set(S.extra, tr, null); set(S.extra2, lerp3(o, li, 0.5), tr, R() < 0.5 ? 5 : 0, 0.4); ex.long = true; if (hatI) hat(HATLIST[hatI]); }
      else { fancy(0.6); set(S.extra2, sc(o, 0.7)); set(S.extra, tr); ex.long = true; hat(HATLIST[hatI] || null); }
      break;
    }
    case 'witch': {
      const ecc = ap.costume ? ap.costume === 'witch2' : pi >= 5 || (pi === 4);
      if (!ecc) {
        const W4 = [['#2c2a36', '#5a3a6a', '#b0b4bc'], ['#1f4a3a', '#6a1e24', '#b8964a'], ['#4a1c2a', '#2a2630', '#c0a050'], ['#23365a', '#8a8c98', '#c0c4cc']][pi % 4].map(C);
        set(S.outer, W4[0], W4[2]); set(S.lining, W4[1]); set(S.trim, W4[2], null, 0, 0.6); set(S.extra2, sc(W4[0], 0.8), pi % 4 === 1 ? W4[1] : sc(W4[0], 1.5), pi % 4 === 1 ? 4 : 0); set(S.extra, sc(W4[1], 0.8)); set(S.hat, sc(W4[0], 0.6));
        wear('witch', false); ex.hair = R() < 0.7 ? 'bun' : 'lowbun'; ex.glassKind = 'square'; ex.long = true;
        hat(hatI === 3 ? 'wide' : hatI === 2 ? 'crooked' : 'pointed'); L.idleStyle = R() < 0.6 ? 1 : 3; L.lean = -0.03; L.girth -= 0.15;
      } else {
        wear('witch2', false); set(S.outer, lerp3(o, li, 0.25), lerp3(o, tr, 0.7), [5, 1, 8, 12][pi % 4], 0.4); set(S.extra2, lerp3(ac, li, 0.5), tr, R() < 0.5 ? 4 : 1); set(S.extra, ac); set(S.lining, lerp3(li, C('#b0a080'), 0.4));
        ex.hair = ['wild', 'curlylong', 'wavy', 'halfup'][hsI % 4]; ex.glassKind = 'goggle'; ex.long = true; ex.glasses = ap.glasses || R() < 0.4;
        if (hatI === 1 || hatI === 2) hat('crooked'); else if (hatI === 5) hat('cap'); else if (hatI >= 3) hat('wide');
        L.clothK = 1.2;
      }
      break;
    }
    case 'stout': {
      if (!fem) { // portly, dapper master
        wear(hatI === 2 || pi % 2 ? 'frock' : 'robe');
        set(S.top, lerp3(li, inn, 0.5), tr, 5, 0.3); set(S.lining, sc(o, 0.6)); set(S.bottom, C('#4a4640'), C('#77706a'), 3); set(S.extra2, lerp3(o, li, 0.4), tr);
        L.girth = Math.max(L.girth, 0.8) + 0.35; L.belly = 0.8; L.face[3] = 1; L.face[0] = 0.8; L.idleStyle = R() < 0.5 ? 2 : 1;
        ex.hair = R.pick(['balding', 'sidepart', 'curly']); ex.long = !(hatI === 2 || pi % 2);
        if (!ex.long) { set(S.trim, sc(o, 0.6), null, 0, 0); L.trim = [0, 0.02]; } else { set(S.extra, tr); set(S.lining, li); }
        if (ap.beard === 1) ex.beard = 'moustache';
        if (hatI) hat(['', 'pointed', 'toque', 'wide', 'cap', 'mortar'][hatI]);
        break;
      }
      wear('gardener', false);
      const E = [['#6a5a3a', '#8a6a40', '#5a6a3a'], ['#5a6040', '#a08050', '#7a4a30'], ['#7a5a40', '#6a7050', '#8a7a50'], ['#66604e', '#907048', '#4a5a50']][pi % 4].map(C);
      set(S.outer, jit(E[0], R), sc(E[1], 0.9), 6); set(S.top, E[2], sc(E[2], 1.3), 1); set(S.extra2, jit(C('#8a7a5c'), R), C('#6a5a44'), R() < 0.5 ? 6 : 1); set(S.shirt, C('#b8ab90'));
      set(S.extra, C('#6a4a2c')); set(S.hands, C('#6a4a2c')); set(S.hat, jit(E[0], R, 0.15), E[2], 6); set(S.legs, C('#5a5048')); set(S.shoes, C('#3a2a1c')); set(S.trim, E[2], null, 0, 0); set(S.metal, BRASS, null, 0, 0.6);
      L.gloves = true; L.girth = Math.max(L.girth, 0.9) + 0.5; L.belly = 0.9; L.dirt = 0.8; L.trim = [0, 0.03]; L.face[3] = 1; L.face[0] = 0.8; L.tendStyle = R() < 0.5 ? 2 : 1;
      ex.hair = fem ? R.pick(['curly', 'curlylong', 'lowbun']) : R.pick(['curly', 'balding']); ex.long = false;
      hat(hatI === 1 ? 'crooked' : 'floppy'); L.handScale = 1.08;
      break;
    }
    case 'gaunt': {
      wear('gaunt');
      const k = jit(C('#232327'), R, 0.1);
      set(S.outer, k, sc(k, 1.5), 0, 0.35); set(S.lining, sc(lerp3(k, o, 0.35), 0.9)); set(S.top, sc(k, 1.25), C('#55555a')); set(S.bottom, k); set(S.trim, k, null, 0, 0); set(S.shirt, C('#b8b8b4')); set(S.shoes, C('#161618'));
      L.trim = [0, 0]; L.girth = Math.min(L.girth, -0.5) - 0.2; L.face = [-0.7, 0.8, 1.3, -1.0]; L.faceIdx = fem ? 11 : 9; L.clothK = 1.4; L.flare = 0.04;
      const pale = lerp3(L.pal[S.skin].a, [0.62, 0.52, 0.45], 0.35); set(S.skin, pale); set(S.hands, pale);
      ex.hair = fem ? 'lank' : R() < 0.75 ? 'lank' : 'slick'; ex.long = true; L.idleStyle = R() < 0.6 ? 3 : 2; L.lean = -0.02;
      if (hatI === 5) hat('hood');
      break;
    }
    case 'matron': {
      const d = jit(C(['#7a2e30', '#3e5470', '#5a6a78', '#6a3a48'][pi % 4]), R);
      set(S.outer, d, C('#b8b0a0')); set(S.shirt, C('#c4c0b6')); set(S.accent, C('#8a1e1c')); set(S.shoes, C('#1e1a18'));
      L.idleStyle = 1; L.tendStyle = 1;
      if (!fem) { wear('staffA'); set(S.extra, C('#4a3020')); set(S.bottom, C('#3a3a40')); L.trim = [0, 0]; break; }
      wear('matron', false);
      ex.hair = 'lowbun'; ex.long = true; hat('nurse');
      break;
    }
    case 'librarian': {
      wear(fem ? 'librarian' : 'gown');
      const d = jit(C(['#3a3440', '#40382e', '#2e3a3a', '#4a3036'][pi % 4]), R);
      set(S.outer, d, C('#8a8070')); set(S.extra2, jit(C(['#6a6070', '#7a6a50', '#56665e', '#806058'][pi % 4]), R), null); set(S.shirt, C('#c8c0b0')); set(S.extra, C('#2a201a'));
      if (!fem) { set(S.top, C('#5a544c'), C('#8a8070')); set(S.lining, C('#3a3430')); L.trim = [0, 0]; }
      ex.hair = fem ? 'bun' : 'slick'; ex.long = true; ex.glasses = ap.glasses ?? true; ex.glassKind = 'half';
      L.girth -= 0.3; L.face[1] = 0.8; L.face[2] = 0.9; L.face[3] = -0.8; L.faceIdx = fem ? 11 : 9; L.idleStyle = R() < 0.5 ? 1 : 3; L.stoop = 0.06;
      break;
    }
    case 'caretaker': {
      wear('caretaker');
      const d = jit(C(['#4e4034', '#45423c', '#54483a', '#3e3a36'][pi % 4]), R);
      set(S.outer, d, C('#6a5a48'), 6); set(S.lining, sc(d, 0.7)); set(S.top, C('#5a3a30'), C('#8a7a60'), 1); set(S.bottom, C('#3c3834')); set(S.scarfA, C('#5e5a48'), C('#4a4638')); set(S.metal, C('#8a8478'), null, 0, 0.8);
      ex.hair = fem ? 'lowbun' : 'balding'; L.stoop = 0.26; L.dirt = 0.6; L.idleStyle = R() < 0.5 ? 2 : 4; L.face = [-0.3, 0.6, 0.9, -0.8]; L.faceIdx = fem ? 11 : 9; L.stripe = 1.6;
      if (age < 60) L.grey = 0.5;
      break;
    }
    case 'gamekeeper': {
      wear('keeper', false);
      set(S.outer, jit(C('#5a4430'), R), C('#6e5a40'), 6, 0.7); set(S.lining, C('#3e3024')); set(S.extra2, C('#4a3a2c')); set(S.top, C('#5e3a2c'), C('#a08860')); set(S.extra, C('#3a2618'));
      set(S.bottom, C('#40362c')); set(S.shoes, C('#2e2018')); set(S.metal, C('#8a7448'), null, 0, 0.7);
      L.grey = 0;
      ex = { hair: 'mane', beard: fem ? null : 'bushy', glasses: false };
      L.girth = 1.5; L.belly = 0.65; L.shoulderW = 0.03; L.handScale = 1.25; L.headScale = 1.04; L.scale = L.height / (1.72 + 0.01); L.dirt = 0.6; L.clothK = 0.6; L.face = [0.8, 0, 0.8, 1];
      L.idleStyle = R() < 0.5 ? 0 : 4; L.tendStyle = 1; L.stoop = 0.04;
      break;
    }
    case 'coach': {
      wear('coach');
      const d = jit(C(['#2e3038', '#4a2a26', '#2a3a4a', '#3a3a2e'][pi % 4]), R);
      set(S.outer, d); set(S.extra2, sc(d, 1.2)); set(S.lining, C('#b8b0a0')); set(S.trim, C('#c0b8a8'), null, 0, 0.2); set(S.top, C('#bdb6a6')); set(S.extra, C('#4a3020')); set(S.bottom, C('#a89c84')); set(S.shoes, C('#2a1e16'));
      set(S.hands, C('#4a3020')); L.gloves = true; set(S.metal, SILVER, null, 0, 0.2);
      ex.hair = 'spiky'; ex.glasses = !!ap.glasses; ex.glassKind = 'goggle'; L.trim = [0.015, 0.025]; L.idleStyle = R() < 0.6 ? 4 : 3; L.lean = -0.03; L.clothK = 1.2;
      break;
    }
    default: { // staff
      const r = (pi + hsI) % 4;
      const M = [['#5a4a3a', '#7a3a2a'], ['#46505a', '#8a7a5a'], ['#56603e', '#6a4a30'], ['#6a5040', '#3e5060'], ['#4e4450', '#8a6a40']][pi % 5].map(C);
      set(S.outer, jit(M[0], R, 0.15), C('#b0a080'), R() < 0.3 ? 1 : 0); set(S.shirt, jit(C('#bdb4a0'), R)); set(S.extra2, jit(C('#a89c84'), R)); set(S.bottom, jit(C('#4a4038'), R)); set(S.metal, BRASS, null, 0, 0.6);
      set(S.top, M[1], C('#b0a080')); set(S.hat, sc(M[0], 0.9)); set(S.lining, sc(M[1], 0.8)); set(S.extra, C('#4a3222')); set(S.trim, M[1], null, 0, 0.1);
      if (fem ? r !== 3 : r === 3 && false) { wear('staffB', false); ex.long = true; }
      else if (r === 3 || (fem && r === 3)) { wear('robe'); set(S.extra2, M[1]); set(S.extra, C('#8a7a5a')); ex.long = true; L.trim = [0, 0.02]; }
      else wear('staffA');
      if (hatI) hat(hatI === 5 ? 'hood' : hatI <= 2 ? HATLIST[hatI] : 'cap');
      L.dirt = 0.3; L.tendStyle = R.int(2);
    }
  }
  const base = common(c, ex);
  const all = [...base, ...parts];
  L.outfits = [all, all, all, all];
  if (L.gloves) L.flags |= 4;
}
function greyHair(c, i) {
  const col = C(i === 8 ? '#cfccc6' : '#8e8b88');
  c.set(S.hair, col); c.set(S.brow, sc(col, 0.7)); c.L.grey = 0;
}
