// Generates the individually identified population.
import { rng, clamp, hashString, weighted } from './util.js';
import { makeNamer } from './names.js';
import { HOUSES, HAIR_STYLES, FACE_VARIANTS, PALETTES, HATS } from '../contract.js';

export const SUBJECTS = {
  charms: { name: 'Charms', act: 'cast', rooms: ['charms_classroom'], core: true },
  transfiguration: { name: 'Transfiguration', act: 'cast', rooms: ['transfiguration_classroom'], core: true },
  potions: { name: 'Potions', act: 'tend', rooms: ['potions_classroom', 'dungeon_classroom_1'], core: true },
  dada: { name: 'Defence Against the Dark Arts', short: 'Defence', act: 'cast', rooms: ['dada_classroom'], core: true },
  history: { name: 'History of Magic', act: 'write', rooms: ['history_classroom'], core: true },
  herbology: { name: 'Herbology', act: 'tend', rooms: ['greenhouse_1', 'greenhouse_2', 'greenhouse_3'], core: true, outdoor: true },
  astronomy: { name: 'Astronomy', act: 'watch', rooms: ['astronomy_deck'], night: true },
  runes: { name: 'Ancient Runes', act: 'write', rooms: ['runes_classroom'], elective: true },
  arithmancy: { name: 'Arithmancy', act: 'write', rooms: ['arithmancy_classroom'], elective: true },
  divination: { name: 'Divination', act: 'listen', rooms: ['divination_classroom', 'classroom_eleven'], elective: true },
  muggle_studies: { name: 'Muggle Studies', act: 'write', rooms: ['muggle_studies'], elective: true },
  creatures: { name: 'Care of Magical Creatures', short: 'Magical Creatures', act: 'watch', rooms: ['paddock'], elective: true, outdoor: true },
  flying: { name: 'Flying', act: 'fly', rooms: ['flying_meadow'], outdoor: true },
};

// [key, name, sex, role, title, archetype, subject, house, age, height, build, extra appearance]
const STAFF = [
  ['head', 'Aldric Vey', 'm', 'headmaster', 'Headmaster', 'headmaster', null, 'ravenclaw', 112, 1.9, 0.35, { beard: 3, hairColor: 8, hat: 1, glasses: true, palette: 0 }],
  ['deputy', 'Morwenna Thale', 'f', 'professor', 'Deputy Headmistress, Transfiguration', 'witch', 'transfiguration', 'gryffindor', 64, 1.76, 0.3, { hat: 1, hairColor: 7, glasses: true, palette: 1, hairStyle: 8 }],
  ['potions', 'Corvane Ashgrove', 'm', 'professor', 'Potions Master', 'gaunt', 'potions', 'slytherin', 47, 1.88, 0.15, { hairColor: 0, hat: 0, palette: 2, skin: 0.08 }],
  ['charms', 'Perrin Quillfeather', 'm', 'professor', 'Charms Master', 'stout', 'charms', 'ravenclaw', 71, 1.5, 0.55, { hairColor: 8, beard: 1, hat: 2, palette: 3 }],
  ['herbs', 'Hettie Bramblecote', 'f', 'professor', 'Herbology Mistress', 'stout', 'herbology', 'hufflepuff', 58, 1.58, 0.85, { hairColor: 7, hat: 3, palette: 4, hairStyle: 3 }],
  ['dada', 'Isolde Marrowgate', 'f', 'professor', 'Defence Mistress', 'witch', 'dada', 'gryffindor', 44, 1.74, 0.4, { hairColor: 3, hat: 0, palette: 5, hairStyle: 6 }],
  ['history', 'Osgood Pellingham', 'm', 'professor', 'Professor of Magical History', 'professor', 'history', 'hufflepuff', 83, 1.7, 0.6, { hairColor: 8, beard: 2, glasses: true, hat: 4, palette: 6 }],
  ['astro', 'Ysolde Carrowmere', 'f', 'professor', 'Professor of Astronomy', 'witch', 'astronomy', 'ravenclaw', 39, 1.72, 0.35, { hairColor: 0, skin: 0.8, hat: 2, palette: 7 }],
  ['runes', 'Leopold Harrowdene', 'm', 'professor', 'Professor of Ancient Runes', 'professor', 'runes', 'ravenclaw', 55, 1.8, 0.5, { beard: 2, glasses: true, hat: 0, palette: 3 }],
  ['arith', 'Sunniva Kettleworth', 'f', 'professor', 'Professor of Arithmancy', 'professor', 'arithmancy', 'slytherin', 50, 1.68, 0.45, { glasses: true, hat: 4, palette: 1 }],
  ['divine', 'Odalys Mirrin', 'f', 'professor', 'Professor of Divination', 'witch', 'divination', 'hufflepuff', 52, 1.66, 0.25, { glasses: true, hat: 5, palette: 6, hairStyle: 3 }],
  ['muggle', 'Barnabas Tilling', 'm', 'professor', 'Professor of Muggle Studies', 'professor', 'muggle_studies', 'hufflepuff', 46, 1.78, 0.65, { hat: 3, palette: 4, beard: 1 }],
  ['beasts', 'Garrick Wolde', 'm', 'professor', 'Master of Magical Creatures', 'professor', 'creatures', 'gryffindor', 60, 1.84, 0.8, { beard: 2, hat: 3, palette: 5, hairColor: 4 }],
  ['coach', 'Rhosyn Kite', 'f', 'coach', 'Flying Instructor', 'coach', 'flying', 'gryffindor', 41, 1.7, 0.4, { hairColor: 7, hairStyle: 0, hat: 0, palette: 2 }],
  ['matron', 'Eluned Sorrelby', 'f', 'matron', 'Matron', 'matron', null, 'hufflepuff', 56, 1.64, 0.6, { hat: 4, palette: 0 }],
  ['librarian', 'Agathe Vellum', 'f', 'librarian', 'Librarian', 'librarian', null, 'ravenclaw', 62, 1.78, 0.15, { glasses: true, hairStyle: 8, hairColor: 1, hat: 0 }],
  ['caretaker', 'Jory Grimsdyke', 'm', 'caretaker', 'Caretaker', 'caretaker', null, null, 67, 1.72, 0.3, { hairColor: 7, beard: 1, hat: 0 }],
  ['keeper', 'Bram Hollowell', 'm', 'gamekeeper', 'Keeper of Keys and Grounds', 'gamekeeper', null, 'gryffindor', 59, 2.5, 1, { beard: 3, hairColor: 1, hairStyle: 3, hat: 0 }],
];
// Assistant masters so that parallel classes each have a teacher.
const ASSIST = ['charms', 'transfiguration', 'potions', 'dada', 'history', 'herbology', 'charms', 'transfiguration', 'potions', 'dada', 'history', 'charms', 'transfiguration', 'dada', 'potions', 'herbology', 'runes', 'creatures'];
const HELPERS = [['groundsman', 'Under-Gardener'], ['groundsman', 'Groundskeeper'], ['porter', 'Castle Porter'], ['porter', 'Hall Steward'], ['nurse', 'Infirmary Assistant'], ['clerk', 'Library Clerk'], ['porter', 'Bell Warden'], ['steward', 'Castle Steward']];

const HOUSE_BIAS = {
  gryffindor: { bold: 0.2, social: 0.08, mischief: 0.1, diligent: -0.05 },
  slytherin: { ambition: 0.2, patience: 0.05, social: -0.03, temper: 0.06 },
  ravenclaw: { studious: 0.22, curious: 0.15, social: -0.06 },
  hufflepuff: { kind: 0.2, patience: 0.12, diligent: 0.08, temper: -0.1 },
};
export const TRAITS = ['social', 'studious', 'bold', 'diligent', 'mischief', 'patience', 'temper', 'curious', 'kind', 'ambition', 'athletic', 'earlyBird'];

function personality(R, house, over = {}) {
  const p = {}, b = HOUSE_BIAS[house] || {};
  for (const t of TRAITS) p[t] = +clamp(0.5 + R.gauss() * 0.32 + (b[t] || 0), 0.03, 0.98).toFixed(2);
  return Object.assign(p, over);
}

function skinAndHair(R, age) {
  const u = R();
  const skin = u < 0.55 ? R.range(0.02, 0.3) : u < 0.75 ? R.range(0.3, 0.55) : u < 0.9 ? R.range(0.55, 0.8) : R.range(0.8, 1);
  let hair;
  if (age > 75) hair = R() < 0.6 ? 8 : 7;
  else if (age > 55 && R() < 0.6) hair = 7;
  else if (skin > 0.5) hair = R() < 0.75 ? 0 : 1;
  else if (skin > 0.3) hair = weighted(R, [[0, 5], [1, 4], [2, 2]], (i) => i[1])[0];
  else hair = weighted(R, [[0, 1], [1, 4], [2, 5], [3, 2], [4, 1.3], [5, 3], [6, 2]], (i) => i[1])[0];
  return [+skin.toFixed(2), hair];
}

function look(R, o) {
  const [skin, hairColor] = skinAndHair(R, o.age);
  return {
    seed: (R() * 4294967296) >>> 0, archetype: 'student', sex: 'm', age: 14, height: 1.65, build: +clamp(0.45 + R.gauss() * 0.3, 0, 1).toFixed(2),
    skin, hairStyle: R.int(0, HAIR_STYLES - 1), hairColor, face: R.int(0, FACE_VARIANTS - 1), house: null,
    palette: R.int(0, PALETTES - 1), hat: 0, beard: 0, glasses: R() < 0.14, badge: false, scarf: R() < 0.6, ...o,
  };
}

export function describe(p) {
  const words = [];
  const W = { social: ['outgoing', 'reserved'], studious: ['bookish', 'unacademic'], bold: ['daring', 'cautious'], diligent: ['punctual', 'easygoing'], mischief: ['mischievous', 'rule-abiding'],
    patience: ['patient', 'impatient'], temper: ['quick-tempered', 'even-tempered'], curious: ['curious', 'incurious'], kind: ['kind', 'aloof'], ambition: ['ambitious', 'content'], athletic: ['sporty', 'sedentary'], earlyBird: ['early riser', 'night owl'] };
  Object.keys(W).map((k) => [k, p[k] - 0.5]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 3).forEach(([k, v]) => words.push(W[k][v > 0 ? 0 : 1]));
  return words.join(', ');
}

export const STAFF_COUNT = STAFF.length + ASSIST.length + HELPERS.length;

/**
 * Build `total` people. Staff come first, then students interleaved across all 28 cohorts so that
 * any prefix is a balanced school and growing the population keeps existing identities.
 */
export function generatePeople(total, seed = 'hogwarts-npcs') {
  const R = rng(seed), namer = makeNamer(R);
  const people = [];
  for (const s of STAFF) namer.reserve(s[1]);
  const nStaff = Math.min(STAFF_COUNT, Math.max(total >= 200 ? STAFF_COUNT : Math.floor(total * 0.15), 0));

  const staff = (o) => { const p = { role: 'staff', year: 0, house: null, subject: null, isStaff: true, friends: [], rivals: [], ...o }; p.id = people.length; people.push(p); return p; };
  for (const [key, name, sex, role, title, archetype, subject, house, age, height, build, ex] of STAFF) {
    if (people.length >= nStaff) break;
    const [first, last] = name.split(' ');
    const over = { head: { patience: 0.95, curious: 0.9, kind: 0.9, temper: 0.1 }, deputy: { diligent: 0.97, mischief: 0.05, temper: 0.5 }, potions: { kind: 0.15, temper: 0.8, patience: 0.3, social: 0.15 },
      caretaker: { temper: 0.95, kind: 0.1, patience: 0.15, earlyBird: 0.1 }, keeper: { kind: 0.95, social: 0.8, bold: 0.8 }, librarian: { temper: 0.75, social: 0.1, studious: 0.98 }, coach: { athletic: 0.98, bold: 0.85 } }[key] || {};
    staff({ key, name, first, last, sex, role, title, subject, house, senior: true, personality: personality(R, house, { diligent: 0.8, mischief: 0.1, ...over }),
      appearance: look(R, { archetype, sex, age, height, build, house, scarf: false, glasses: false, ...ex }) });
  }
  ASSIST.forEach((subject, i) => {
    if (people.length >= nStaff) return;
    const sex = i % 2 ? 'f' : 'm', n = namer.name(sex), age = R.int(28, 78), house = HOUSES[i % 4];
    const archetype = sex === 'f' ? (R() < 0.5 ? 'witch' : 'professor') : R.pick(['professor', 'professor', 'gaunt', 'stout']);
    staff({ key: 'assist' + i, name: n.full, first: n.first, last: n.last, sex, role: 'professor', title: `${SUBJECTS[subject].short || SUBJECTS[subject].name} Tutor`, subject, house,
      personality: personality(R, house, { diligent: 0.75 }),
      appearance: look(R, { archetype, sex, age, height: +(sex === 'f' ? R.range(1.56, 1.78) : R.range(1.66, 1.92)).toFixed(2), house, scarf: false, hat: R() < 0.6 ? R.int(1, HATS - 1) : 0, beard: sex === 'm' && R() < 0.5 ? R.int(1, 3) : 0, build: archetype === 'stout' ? 0.85 : archetype === 'gaunt' ? 0.15 : +R.range(0.3, 0.65).toFixed(2) }) });
  });
  HELPERS.forEach(([role, title], i) => {
    if (people.length >= nStaff) return;
    const sex = R() < 0.5 ? 'f' : 'm', n = namer.name(sex), age = R.int(25, 70);
    staff({ key: 'help' + i, name: n.full, first: n.first, last: n.last, sex, role, title, personality: personality(R, null),
      appearance: look(R, { archetype: role === 'nurse' ? 'matron' : role === 'clerk' ? 'librarian' : 'staff', sex, age, height: +R.range(1.58, 1.88).toFixed(2), scarf: false, hat: R() < 0.3 ? R.int(3, 4) : 0, beard: sex === 'm' && R() < 0.4 ? R.int(1, 2) : 0 }) });
  });

  // students
  const cohorts = [];
  for (let y = 1; y <= 7; y++) for (let h = 0; h < 4; h++) cohorts.push({ i: cohorts.length, house: HOUSES[h], year: y, key: `${HOUSES[h]}_${y}`, members: [], cliques: [] });
  const nStud = Math.max(0, total - people.length);
  // stable per-student RNG so identities survive population changes
  const base = hashString(seed);
  for (let k = 0; k < nStud; k++) {
    const c = cohorts[(k * 11) % 28]; // 11 is coprime with 28: spreads any prefix
    const S = rng(base + k * 7919);
    const idx = c.members.length;
    const sex = (idx + c.i) % 2 ? 'f' : 'm';
    const n = namer.name(sex);
    const age = 10 + c.year;
    const grow = (c.year - 1) / 6;
    const hgt = (sex === 'f' ? 1.43 + 0.23 * Math.sqrt(grow) : 1.42 + 0.37 * Math.pow(grow, 0.85)) + S.gauss() * 0.07;
    const pers = personality(S, c.house);
    const p = { id: people.length, name: n.full, first: n.first, last: n.last, sex, role: 'student', title: `Year ${c.year} student`, year: c.year, house: c.house, cohort: c, isStaff: false,
      personality: pers, friends: [], rivals: [], appearance: look(S, { sex, age, height: +clamp(hgt, 1.34, 1.92).toFixed(2), house: c.house }) };
    // prefects: first boy and girl of each senior cohort
    if (c.year >= 5 && idx < 2) {
      p.role = 'prefect'; p.title = 'Prefect'; p.appearance.badge = true; pers.diligent = Math.max(pers.diligent, 0.8); pers.mischief = Math.min(pers.mischief, 0.25);
      if (c.year === 7 && ((c.house === 'ravenclaw' && sex === 'f') || (c.house === 'hufflepuff' && sex === 'm'))) { p.title = sex === 'f' ? 'Head Girl' : 'Head Boy'; p.head = true; }
    }
    c.members.push(p); people.push(p);
  }

  // cliques, friendships, rivalries, teams
  const Q = rng(base ^ 0x5bd1e995);
  let cid = 0;
  for (const c of cohorts) {
    const m = c.members.slice();
    for (let i = m.length - 1; i > 0; i--) { const j = Math.floor(Q() * (i + 1)); [m[i], m[j]] = [m[j], m[i]]; }
    // loosely sort by temperament so cliques cohere
    m.sort((a, b) => (a.sex < b.sex ? -1 : a.sex > b.sex ? 1 : 0) || 0);
    const mixed = []; const A = m.filter((p) => p.sex === 'f'), B = m.filter((p) => p.sex === 'm');
    while (A.length || B.length) { const src = (Q() < 0.5 ? A : B).length ? (mixed.length % 7 < 4 ? A : B) : A.length ? A : B; const from = src.length ? src : A.length ? A : B; for (let t = 0; t < 3 && from.length; t++) mixed.push(from.pop()); }
    let i = 0;
    while (i < mixed.length) {
      let n = Q.int(2, 5); if (mixed.length - i - n < 2) n = mixed.length - i;
      const cl = { id: cid++, members: mixed.slice(i, i + n), cohort: c, seed: (Q() * 1e9) | 0 };
      i += n; c.cliques.push(cl);
      const avg = {}; for (const t of TRAITS) avg[t] = cl.members.reduce((s, p) => s + p.personality[t], 0) / cl.members.length;
      cl.traits = avg; cl.leader = cl.members[0];
      for (const p of cl.members) { p.clique = cl; for (const o of cl.members) if (o !== p) p.friends.push(o.id); }
    }
  }
  const students = people.filter((p) => !p.isStaff);
  for (const p of students) {
    const same = cohorts.filter((c) => c.year === p.year);
    if (Q() < 0.45) { const c = Q.pick(same); const o = c.members.length && Q.pick(c.members); if (o && o !== p && !p.friends.includes(o.id)) { p.friends.push(o.id); o.friends.push(p.id); } }
    if (Q() < 0.25 + p.personality.temper * 0.4) {
      const opp = { gryffindor: 'slytherin', slytherin: 'gryffindor', ravenclaw: 'slytherin', hufflepuff: 'slytherin' }[p.house];
      const c = Q() < 0.6 ? same.find((c) => c.house === opp) : Q.pick(same);
      const o = c.members.length && Q.pick(c.members);
      if (o && o !== p && !p.friends.includes(o.id) && !p.rivals.includes(o.id)) { p.rivals.push(o.id); o.rivals.push(p.id); }
    }
  }
  // quidditch squads: 7 players + 3 reserves per house
  const teams = {};
  const POS = ['seeker', 'chaser', 'chaser', 'chaser', 'beater', 'beater', 'keeper', 'reserve', 'reserve', 'reserve'];
  for (const h of HOUSES) {
    const pool = students.filter((p) => p.house === h && p.year >= 2 && !p.head).sort((a, b) => b.personality.athletic + b.personality.bold * 0.4 - (a.personality.athletic + a.personality.bold * 0.4));
    teams[h] = pool.slice(0, 10);
    teams[h].forEach((p, i) => { p.team = h; p.position = POS[i]; if (i === 1) p.captain = true; });
  }
  // the evening reader in the window study, and a night-shift successor
  const readers = students.filter((p) => p.year >= 4 && p.year <= 6 && !p.team && p.role === 'student').sort((a, b) => b.personality.studious - b.personality.earlyBird * 0.5 - (a.personality.studious - a.personality.earlyBird * 0.5));
  const first = readers.find((p) => p.sex === 'f' || p.appearance.sex === 'f') || readers[0];
  const second = readers.find((p) => p !== first);
  if (first) {
    first.reader = 1;
    // the one face seen through the window in the blizzard: hair drawn back off the face, warm colouring
    const ap = first.appearance;
    if (ap.sex === 'f') Object.assign(ap, { hairStyle: 7, hairColor: ap.skin < 0.5 ? 3 : 1, glasses: false, scarf: true, hat: 0, hero: true });
    else ap.hero = true;
  }
  if (second) second.reader = 2;

  // staff friendships
  const st = people.filter((p) => p.isStaff);
  for (const p of st) for (let i = 0; i < 2 && st.length > 3; i++) { const o = Q.pick(st); if (o !== p && !p.friends.includes(o.id)) { p.friends.push(o.id); o.friends.push(p.id); } }
  const by = (k) => st.find((p) => p.key === k);
  if (by('potions') && by('dada')) { by('potions').rivals.push(by('dada').id); by('dada').rivals.push(by('potions').id); }
  for (const p of people) { p.nature = describe(p.personality); if (!p.clique) p.clique = { id: cid++, members: [p], seed: (Q() * 1e9) | 0, traits: p.personality, leader: p, cohort: null }; }
  return { people, cohorts, teams, staff: st, students };
}
