// Deterministic identities and appearance for portrait sitters.
import { rng, toLinear } from '../../../engine/math.js';

const MALE = ['Aldous', 'Bartholomew', 'Cuthbert', 'Edmund', 'Gawain', 'Humphrey', 'Jasper', 'Leofric', 'Osric', 'Peregrine', 'Quentin', 'Roderick', 'Silas', 'Tobias', 'Ulric', 'Wystan', 'Ambrose', 'Benedict', 'Crispin', 'Dunstan', 'Eustace', 'Florian', 'Gideon', 'Ignatius', 'Jocelyn', 'Lambert', 'Magnus', 'Nathaniel', 'Obadiah', 'Philemon', 'Rupert', 'Septimus', 'Thaddeus', 'Valentine', 'Wilfred', 'Athelstan', 'Barnaby', 'Clement', 'Digby', 'Ezekiel', 'Fergus', 'Gervase', 'Horatio', 'Ivo', 'Lucan', 'Mortimer', 'Anselm', 'Cyprian', 'Evander', 'Hieronymus', 'Leopold', 'Mungo', 'Oswin', 'Prospero', 'Reynard', 'Tancred', 'Aurelio', 'Cosimo', 'Matthias', 'Soren', 'Idris', 'Casimir', 'Emeric', 'Hadrian'];
const FEMALE = ['Adelaide', 'Beatrix', 'Cecily', 'Dorothea', 'Elspeth', 'Philippa', 'Griselda', 'Honoria', 'Isolde', 'Jessamy', 'Leonora', 'Margery', 'Ottoline', 'Perpetua', 'Rosamund', 'Susannah', 'Thomasina', 'Ursula', 'Winifred', 'Agatha', 'Blanche', 'Clemence', 'Euphemia', 'Guinevere', 'Hester', 'Imogen', 'Lavinia', 'Millicent', 'Prudence', 'Theodora', 'Verity', 'Alys', 'Bridget', 'Constance', 'Drusilla', 'Eglantine', 'Fenella', 'Gwendolen', 'Hepzibah', 'Ismay', 'Jacquetta', 'Lettice', 'Maud', 'Nerissa', 'Oriana', 'Petronella', 'Rhiannon', 'Sabina', 'Tamsin', 'Ysabeau', 'Zinnia', 'Araminta', 'Calliope', 'Delphine', 'Eudora', 'Henrietta', 'Lucasta', 'Melisande', 'Sophronia', 'Wilhelmine', 'Aveline', 'Cordelia', 'Ione', 'Seraphine'];
const SUR_A = ['Ash', 'Black', 'Bram', 'Cold', 'Dun', 'Elder', 'Fair', 'Grey', 'Hart', 'Hollow', 'Iron', 'Kings', 'Lang', 'Marl', 'Morrow', 'North', 'Oak', 'Pen', 'Quill', 'Ravens', 'Rook', 'Salt', 'Thorn', 'Under', 'Wether', 'Wolf', 'Wren', 'Amber', 'Cinder', 'Gallow', 'Harrow', 'Moss', 'Pell', 'Sedge', 'Tallow', 'Vane', 'Wych', 'Yarrow', 'Fenn', 'Grim'];
const SUR_B = ['worth', 'mere', 'croft', 'wick', 'ford', 'by', 'stone', 'well', 'combe', 'hurst', 'leigh', 'shaw', 'thorpe', 'wood', 'grave', 'marsh', 'dale', 'cott', 'ridge', 'vane', 'lock', 'moor', 'stead', 'whistle', 'bottom', 'weather'];

const ROLES = {
  general: ['Alchemist', 'Herbologist', 'Astronomer', 'Transfigurer', 'Chronicler', 'Enchantress|Enchanter', 'Potioneer', 'Arithmancer', 'Duellist', 'Cartographer', 'Wandmaker', 'Dragon Keeper', 'Healer', 'Runesmith', 'Poet', 'Magizoologist', 'Seer', 'Curse-breaker', 'Librarian', 'Ambassador', 'Inventor', 'Falconer', 'Apothecary', 'Composer', 'Magistrate', 'Explorer', 'Broomwright', 'Ghost Liaison', 'Charms Mistress|Charms Master', 'Beekeeper Royal'],
  heads: ['Headmistress|Headmaster'],
  founders: ['Founder of the East Tower', 'Warden of the Gate', 'Benefactress|Benefactor', 'Keeper of the Seals', 'Architect of the Keep', 'Chancellor', 'Patroness|Patron of the School'],
  knights: ['Knight Errant', 'Champion', 'Castellan', 'Master-at-Arms', 'Dragonslayer', 'Standard Bearer', 'Warden of the Marches'],
  kitchen: ['Master Cook', 'Confectioner', 'Cellarer', 'Brewer', 'Gourmand', 'Orchard Keeper', 'Pastry Sorceress|Pastry Sorcerer'],
  grim: ['Gaoler', 'Hexbreaker', 'Keeper of Forbidden Things', 'Disgraced Alchemist', 'Oathbinder'],
};
ROLES.well = [...ROLES.general, ...ROLES.knights, 'Stairwright', 'Professor of Levitation'];

const TEMPERS = ['genial', 'haughty', 'scholarly', 'drowsy', 'gossipy', 'irascible', 'curious', 'melancholy', 'jovial', 'stern'];

const SKIN = ['#e8c0a0', '#dcae8c', '#d0a07c', '#c49070', '#b07c5c', '#94644a', '#7a5038', '#5e3c2a', '#e2b49a', '#c89878'];
const HAIR = ['#1c1612', '#2e2018', '#4a3020', '#6a4428', '#6a3420', '#8a5430', '#98804e', '#a89468', '#3a2a22'];
const GREY = ['#8a8680', '#b0aca4', '#cfcac0', '#6e6a66'];
// muted old-master pigments
const CLOTH = ['#5a1a16', '#6e2a1c', '#3a1418', '#1e2a44', '#24384a', '#1c2e26', '#2e3a22', '#4a3a1c', '#6a5020', '#2a2420', '#1a1818', '#3a2a30', '#46343a', '#5a5048', '#7a6a50', '#34404a', '#5c3a22', '#40261a', '#26302e', '#6a3a30', '#8a7a68', '#3e4a5a'];
const TRIM = ['#a07a38', '#8a6a30', '#b08a48', '#8a8478', '#6a1c18', '#c0b090', '#2a3a5a', '#7a5a2a'];
const GEMS = ['#8a1018', '#184a30', '#1a2a70', '#a06a10', '#d8d0c0', '#5a1a50'];

const lin = (h, k = 1) => toLinear(h).map((v) => v * k);
const jitter = (R, c, a = 0.15) => c.map((v) => Math.max(0, v * (1 + R.range(-a, a))));

export function makeSitters(slots) {
  const used = new Set();
  return slots.map((slot, i) => {
    const R = rng('sitter:' + slot.id + ':' + i);
    const theme = slot.theme || 'general';
    let fem = R.chance(theme === 'knights' ? 0.25 : 0.45);
    let name;
    for (let k = 0; k < 50; k++) {
      const first = R.pick(fem ? FEMALE : MALE);
      let sur = R.pick(SUR_A) + R.pick(SUR_B);
      if (R.chance(0.12)) sur = 'de ' + sur; else if (R.chance(0.08)) sur += '-' + R.pick(SUR_A) + R.pick(SUR_B);
      name = first + ' ' + sur;
      if (!used.has(name)) break;
    }
    used.add(name);
    let role = R.pick(ROLES[theme] || ROLES.general);
    if (role.includes('|')) { const [a, b] = role.split('|'); role = fem ? a : b; }
    const knight = ROLES.knights.includes(role);
    const head = theme === 'heads';
    const cook = theme === 'kitchen';
    let title = '';
    if (knight) title = fem ? 'Dame ' : 'Sir ';
    else if (head || /Professor|Mistress|Master$|Arithmancer|Transfigurer/.test(role)) title = 'Professor ';
    else if (theme === 'founders' || R.chance(0.15)) title = fem ? 'Lady ' : 'Lord ';
    else if (R.chance(0.1)) title = fem ? 'Madame ' : 'Magister ';
    const year = theme === 'founders' ? R.int(990, 1250) : R.int(1100, 1890);

    const age = head ? R.range(0.55, 1) : knight ? R.range(0.1, 0.7) : Math.pow(R(), 0.8);
    const fat = cook ? R.range(0.4, 1) : R.range(-0.6, 0.8) * (R.chance(0.2) ? 1.2 : 0.8);
    const skinI = R.chance(0.7) ? R.pick([0, 1, 2, 3, 8, 9]) : R.int(4, 7);
    const skin = jitter(R, lin(SKIN[skinI], 0.8), 0.06).map((v, k) => v * [1.0, 0.93, 0.86][k]);
    let hairC = lin(skinI >= 5 && skinI <= 7 ? R.pick(HAIR.slice(0, 3)) : R.pick(HAIR));
    if (age > 0.6 || (age > 0.45 && R.chance(0.4))) hairC = lin(R.pick(GREY), 0.5);

    let hair, beard = 0, hat = 0, garb, collar, pose, prop = R.int(0, 6);
    if (fem) hair = R.pick([4, 5, 5, 6, 7, 7, 8, 10, 10, 3, 9]);
    else hair = age > 0.6 ? R.pick([2, 2, 1, 4, 4, 9, 3, 5, 0]) : R.pick([1, 1, 3, 4, 4, 6, 9, 5, 1, 3]);
    if (!fem) beard = age > 0.55 ? R.pick([3, 4, 4, 6, 2, 3, 0]) : R.pick([0, 0, 1, 2, 2, 5, 5, 3, 6]);
    if (knight) { garb = 3; collar = R.pick([0, 0, 4]); pose = 3; prop = 5; hat = R.chance(0.2) ? 5 : 0; if (beard === 4) beard = 2; }
    else {
      garb = fem ? R.pick([4, 4, 4, 0, 5, 1, 2]) : R.pick([0, 0, 1, 2, 2, 5, 5, 6]);
      if (head) garb = R.pick([0, 0, 5]);
      collar = garb === 4 ? R.pick([6, 6, 0, 4, 1]) : garb === 2 ? R.pick([1, 1, 3, 4]) : garb === 6 ? 0 : garb === 5 ? R.pick([4, 0]) : R.pick([0, 2, 3, 4, 5, 5, 1]);
      if (R.chance(head ? 0.75 : 0.45)) hat = fem ? R.pick([1, 2, 5, 7, 7, 11, 3, 9, 6]) : R.pick([1, 1, 2, 2, 3, 4, 8, 9, 10, 6, 5]);
      if (garb === 6) hat = R.chance(0.5) ? 6 : 0;
      if (theme === 'founders' && R.chance(0.5)) hat = 5;
      pose = R.pick([0, 0, 0, 1, 2, 3, 3, 4]);
      if (prop === 5) prop = 0;
      if (cook) { prop = R.pick([1, 6]); garb = R.pick([1, 2]); collar = 3; hat = R.pick([0, 3, 10]); }
      if (/Scholar|Librarian|Chronicler|Arithmancer|Runesmith/.test(role)) { pose = 3; prop = R.pick([3, 4]); }
      if (/Seer|Astronomer/.test(role)) { pose = 3; prop = 2; }
    }
    if (hat === 6 && garb === 4) garb = 0;
    const mute = (c) => { const l = c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15; const k = Math.min(1, 0.16 / Math.max(l, 1e-3)); return c.map((v) => (l + (v - l) * 0.8) * k); };
    const cloth = mute(jitter(R, lin(theme === 'grim' ? R.pick(['#1a1818', '#2a2420', '#3a1418', '#26302e']) : R.pick(CLOTH), 1.5)));
    const inner = mute(jitter(R, lin(R.pick(CLOTH), 1.6)));
    const trim = lin(R.pick(TRIM));
    const hatC = R.chance(0.5) ? cloth.map((v) => v * 0.9) : lin(R.pick(CLOTH), 1.4);
    const side = R.chance(0.7) ? -1 : 1; // light mostly from the upper left
    const yaw = R.range(0.15, 0.55) * (R.chance(0.6) ? -side : side) * (R.chance(0.15) ? 0.2 : 1);
    const L = [side * R.range(0.75, 1.05), R.range(0.5, 0.8), R.range(0.42, 0.62)];
    const warm = R.range(0, 1);
    const key = [3.0, 3.0 * (0.84 - warm * 0.08), 3.0 * (0.68 - warm * 0.14)];
    const amb = [0.10 + R() * 0.03, 0.08 + R() * 0.025, 0.065 + R() * 0.03];
    const temper = head ? R.pick(['drowsy', 'drowsy', 'scholarly', 'stern', 'genial']) : knight ? R.pick(['irascible', 'jovial', 'haughty', 'stern']) : cook ? R.pick(['jovial', 'genial']) : theme === 'grim' ? R.pick(['stern', 'irascible', 'melancholy']) : R.pick(TEMPERS);
    const smile = temper === 'jovial' || temper === 'genial' ? 1 : temper === 'stern' || temper === 'irascible' || temper === 'melancholy' ? -1 : R.range(-0.5, 0.5);
    const look = { hair, beard, hat, garb, collar, pose, prop, yaw, fat, skin, hairC, cloth, inner, trim, hatC, gem: lin(R.pick(GEMS), 1.5),
      seed: R.range(1, 90), pattern: R.chance(0.6) ? 0 : R.pick([1, 1, 3, 4, 5]), faceW: R.range(0.94, 1.06), jawW: R.range(0.92, 1.1), chin: R.range(0.96, 1.05),
      noseL: R.range(0.92, 1.12) + age * 0.04, noseW: R.range(0.88, 1.2) - (fem ? 0.08 : 0), brow: R.range(-1, 1), browAng: temper === 'stern' || temper === 'irascible' ? -1 : temper === 'melancholy' ? 1 : R.range(-0.6, 0.6),
      mouthW: R.range(0.9, 1.12), smile, eyeOpen: R.range(0.9, 1.15) - age * 0.15, flush: R(), cheek: R(), recede: R() * (0.4 + age),
      glasses: !knight && R.chance(head ? 0.4 : 0.1), bodyYaw: yaw * 0.6 + R.range(-0.15, 0.15), shoulders: R.range(0.93, 1.07), hand: R.sign(), sash: R.chance(0.6), ermine: R.chance(0.25), light: side };
    const tall = hat === 1 || hat === 2 || hat === 11;
    return {
      index: i, name: title + name, role, year, died: year + R.int(55, 130), sex: fem ? 'f' : 'm', age, temper, theme,
      look: Object.assign(look, { tall }), lit: [...key, 1, ...L, 0, ...amb, 1, side * 0.5, -0.8, 0.16, 0],
      eye: R.pick([[0.16, 0.1, 0.06], [0.2, 0.26, 0.3], [0.22, 0.24, 0.14], [0.1, 0.07, 0.05], [0.3, 0.3, 0.28]]),
      traits: { sociable: R(), studious: R() * (temper === 'scholarly' ? 0.4 : 1) + (temper === 'scholarly' ? 0.6 : 0), sleepy: temper === 'drowsy' ? 0.95 : R() * 0.7, wander: R(), curious: temper === 'curious' ? 1 : R() },
    };
  });
}

