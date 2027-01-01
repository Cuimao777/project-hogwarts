// Chooses an archetype, palette and mood for every generated room, and tunes its shell to match.
import { rng, hashString, clamp } from '../../lib.js';
import { PALETTES, palByName, mix, mul } from './mats.js';

export const KINDS = ['classroom', 'office', 'study', 'store', 'quarters', 'gallery', 'disused', 'attic', 'cellar', 'corridor', 'landing', 'tower_room'];
const ALIAS = { staff: 'study', library: 'study', hospital: 'quarters', kitchen: 'store', secret: 'disused', antechamber: 'gallery', hall: 'cellar', bathroom: 'gallery', belfry: 'landing', owlery: 'tower_room', dorm: 'quarters', common: 'study' };
export const kindOf = (k) => (KINDS.includes(k) ? k : ALIAS[k] || null);

// [name, weight, minArea]
export const ARCH = {
  classroom: [['rows', 2.2], ['exam', 1.5, 150], ['lecture', 1.6, 100], ['horseshoe', 2, 70], ['circle', 1.2, 100], ['collegiate', 1.5, 110], ['seminar', 2, 60], ['islands', 2, 60], ['workshop', 1.6, 60], ['music', 1.6, 60], ['herbarium', 1.6, 60], ['maps', 1.5, 60], ['alchemy', 1.6, 60], ['scriptorium', 1.3, 60], ['stars', 1.2, 120], ['studio', 1.2, 90], ['practice', 1.2, 110], ['beasts', 1.2, 100], ['seance', 1.1, 50], ['runes', 1, 100], ['tutorial', 2.5, 0, 85]],
  office: [['scholar', 3], ['alchemist', 2], ['astronomer', 2], ['naturalist', 2], ['duellist', 1.6], ['registrar', 2], ['parlour', 2], ['antiquarian', 1.6], ['maestro', 1.2, 70], ['mystic', 1.2]],
  study: [['reading', 3], ['carrels', 2, 70], ['lounge', 2.5], ['stacks', 2, 100], ['games', 1.6], ['scriptorium', 1.5, 70], ['atelier', 1.2], ['maps', 1.2], ['recital', 1, 80]],
  quarters: [['suite', 3, 70], ['twin', 2], ['dormitory', 2, 90], ['bedsit', 2], ['rustic', 1.6], ['boudoir', 1.6, 60], ['infirmary', 1, 90], ['bachelor', 1.6], ['family', 1.4, 110]],
  store: [['provisions', 3], ['apothecary', 2], ['textiles', 2], ['brooms', 1.6], ['archive', 2], ['furniture', 1.6], ['chandlery', 1.4], ['armoury', 1.6], ['crockery', 1.6], ['mason', 1.4], ['luggage', 1.4], ['curios', 1.2]],
  cellar: [['wine', 3], ['larder', 2], ['brewery', 2], ['vault', 1.5], ['oubliette', 1]],
  gallery: [['sculpture', 3], ['paintings', 2.5], ['curiosities', 2], ['tapestries', 1.6], ['heraldry', 1.8], ['antiquities', 1.6], ['naturalia', 1.4, 80], ['trophies', 1.4]],
  disused: [['abandoned', 3], ['shrouded', 2.5], ['collapse', 2, 60], ['overgrown', 2], ['hideout', 2], ['hoard', 2, 60], ['scorched', 1.4], ['ritual', 1.2], ['repairs', 1.4, 70], ['flooded', 1.2]],
  attic: [['lumber', 3], ['archive', 2], ['roost', 1.6], ['refuge', 2], ['laundry', 1.4]],
  corridor: [['heraldic', 3], ['statuary', 2.5], ['scholarly', 2], ['service', 1.5], ['austere', 2], ['martial', 1.5], ['verdant', 1.2]],
  landing: [['rest', 3], ['watch', 2], ['shrine', 2], ['stores', 1.5], ['reading', 2], ['bare', 1.5], ['garden', 1.2], ['lookout', 1.2]],
  tower_room: [['observatory', 3], ['retreat', 2.5], ['aviary', 1.6], ['guardroom', 1.8], ['loft', 1.8], ['solar', 1.8], ['hermitage', 1.6], ['orrery', 1.4, 120], ['conservatory', 1.6]],
};

const BIAS = [ // building flavours nudge the choice
  [/library|scriptorium|outer_hall|chancery|muniment/, { scriptorium: 3, archive: 4, stacks: 3, reading: 2, scholarly: 4, registrar: 3, scholar: 2, carrels: 2 }],
  [/armoury|barbican|northeast|sentinel|bridge|far_gate|postern/, { practice: 3, armoury: 4, duellist: 4, martial: 4, watch: 3, guardroom: 4, heraldry: 3 }],
  [/hospital|infirmary/, { infirmary: 5, apothecary: 3, herbarium: 2, textiles: 2, alchemy: 1.5 }],
  [/astronomy|headmaster|north_tower/, { observatory: 4, orrery: 3, astronomer: 3, stars: 3, lookout: 3 }],
  [/kitchens/, { provisions: 5, service: 5, crockery: 3 }],
  [/bell/, { music: 3, maestro: 3, solar: 3 }],
  [/west_tower/, { aviary: 5 }],
  [/cloister|chapter/, { collegiate: 3, shrine: 3, hermitage: 3, runes: 2 }],
];
const NAMED = { cellars: 'wine', filch_office: 'registrar', matron_office: 'alchemist', dada_office: 'duellist', flitwick_office: 'scholar', mcgonagall_study: 'scholar', history_classroom: 'lecture', arithmancy_classroom: 'runes', runes_classroom: 'runes', muggle_studies: 'workshop', charms_classroom: 'horseshoe', transfiguration_classroom: 'rows', dada_classroom: 'practice', classroom_eleven: 'herbarium', trophy_room: 'trophies', armour_gallery: 'heraldry', erised_classroom: 'abandoned', hospital_wing: 'infirmary', staff_room: 'lounge', potions_store: 'apothecary', dungeon_2: 'oubliette', dungeon_4: 'vault', undercroft_vault: 'vault', astronomy_classroom: 'stars', divination_classroom: 'seance', potions_classroom: 'alchemy', potions_office: 'alchemist', headmaster_office: 'antiquarian', owlery: 'aviary', kitchens: 'provisions', library: 'stacks', restricted_section: 'stacks', dungeon_hall: 'oubliette', belfry: 'bare', clock_room: 'stores', forbidden_corridor_room: 'abandoned', chamber_of_secrets: 'flooded' };

const assigned = new Map();
function weighted(list, r, area, bld) {
  const bias = BIAS.find(([re]) => re.test(bld || ''))?.[1] || {};
  let tot = 0; const ws = list.map(([n, w, min, mx]) => { const v = (min && area < min) || (mx && area > mx) ? 0 : w * (bias[n] || 1); tot += v; return v; });
  let t = r() * tot;
  for (let i = 0; i < list.length; i++) { t -= ws[i]; if (t <= 0 && ws[i] > 0) return list[i][0]; }
  return list[0][0];
}
/** Deal archetypes out like cards so that neighbours in one building differ. */
export function assignAll(spaces) {
  assigned.clear();
  const decks = new Map();
  const list = spaces.filter((S) => S.room && !S.dead && kindOf(S.kind)).sort((a, b) => (a.id < b.id ? -1 : 1));
  for (const S of list) {
    const k = kindOf(S.kind);
    if (NAMED[S.id]) { assigned.set(S.id, NAMED[S.id]); continue; }
    if (k === 'corridor') continue; // corridors share a look per building
    const key = k + ':' + (k === 'landing' || k === 'tower_room' ? '' : S.building);
    let D = decks.get(k); if (!D) decks.set(k, (D = { r: rng('deck:' + k), cards: [], last: new Map() }));
    const draw = () => {
      if (!D.cards.length) { for (const [n, w] of ARCH[k]) for (let i = 0; i < Math.max(1, Math.round(w * 1.5)); i++) D.cards.push(n); for (let i = D.cards.length - 1; i > 0; i--) { const j = (D.r() * (i + 1)) | 0; [D.cards[i], D.cards[j]] = [D.cards[j], D.cards[i]]; } }
    };
    draw();
    const recent = D.last.get(key) || [];
    const bias = BIAS.find(([re]) => re.test(S.building || ''))?.[1];
    const cramped = k === 'classroom' && (S.room.area || 0) >= 150 && S.area < 125, roomy = k === 'classroom' && (S.room.area || 0) >= 150 && S.area < 165;
    const ok = (n) => { const e = ARCH[k].find((q) => q[0] === n); return !(e[2] && S.area < e[2]) && !(e[3] && Math.max(S.area, S.room.area || 0) > e[3] + 40) && !(e[3] && S.area > e[3]) && !(cramped && e[2] > 80 && !/rows|lecture|collegiate|practice/.test(n)) && !(roomy && /stars|studio|circle|maps/.test(n)); }
    let pick = null;
    if (bias && D.r() < 0.45) { const c = weighted(ARCH[k], D.r, S.area, S.building); if (bias[c] && !recent.includes(c)) pick = c; }
    if (!pick) {
      let i = D.cards.findIndex((n) => ok(n) && !recent.includes(n));
      if (i < 0) { D.cards = []; draw(); i = D.cards.findIndex((n) => ok(n) && !recent.includes(n)); }
      if (i < 0) i = D.cards.findIndex(ok);
      pick = i >= 0 ? D.cards.splice(i, 1)[0] : (ARCH[k].find((e) => !e[2] && !e[3]) || ARCH[k][0])[0];
    }
    recent.push(pick); if (recent.length > Math.min(4, ARCH[k].length - 2)) recent.shift();
    D.last.set(key, recent);
    assigned.set(S.id, pick);
  }
}

const PALS = {
  herbarium: ['moss', 'forest', 'sage', 'harvest'], naturalist: ['moss', 'forest', 'sage', 'autumn'], conservatory: ['moss', 'sage', 'forest', 'teal'],
  stars: ['midnight', 'indigo', 'teal'], astronomer: ['midnight', 'indigo', 'teal'], observatory: ['midnight', 'indigo'], orrery: ['midnight', 'indigo', 'teal'],
  seance: ['heather', 'ember', 'oxblood', 'autumn'], mystic: ['heather', 'indigo', 'oxblood'], alchemy: ['forest', 'teal', 'oxblood', 'slate'], alchemist: ['forest', 'teal', 'autumn'],
  boudoir: ['rose', 'heather', 'sage', 'teal'], rustic: ['autumn', 'harvest', 'leather', 'moss'], infirmary: ['sage', 'slate', 'teal'], duellist: ['oxblood', 'slate', 'ember', 'leather'],
  music: ['ember', 'midnight', 'harvest', 'teal'], workshop: ['leather', 'autumn', 'slate', 'moss', 'oxblood'], beasts: ['leather', 'moss', 'autumn', 'forest'], practice: ['ember', 'slate', 'oxblood', 'forest'],
};
const HOUSE = [[/gryffindor/, 'ember'], [/ravenclaw/, 'midnight'], [/slytherin/, 'forest'], [/hufflepuff/, 'harvest']];

const cache = new Map();
export function planFor(S) {
  let p = cache.get(S.id); if (p) return p;
  const kind = kindOf(S.kind) || 'study';
  const r = rng(hashString('plan:' + S.id) ^ 0x5bd1e995);
  const B = rng(hashString('bplan:' + S.building));
  let arch = assigned.get(S.id) || NAMED[S.id];
  if (!arch) arch = kind === 'corridor' ? (r() < 0.7 ? weighted(ARCH.corridor, rng(hashString('corr:' + S.building)), S.area, S.building) : weighted(ARCH.corridor, r, S.area, S.building)) : weighted(ARCH[kind], r, S.area, S.building);
  if (S.underground && kind === 'classroom' && !NAMED[S.id]) arch = r.pick(['alchemy', 'practice', 'runes', 'workshop']);
  if (S.underground && kind === 'landing') arch = r.pick(['stores', 'watch', 'shrine', 'bare']);
  if (S.underground && kind === 'corridor') arch = r.pick(['service', 'austere', 'martial']);
  const house = HOUSE.find(([re]) => re.test(S.building || '') || re.test(S.id));
  let pal = PALS[arch] ? palByName(r.pick(PALS[arch])) : r.pick(PALETTES);
  if (house && r() < 0.75) pal = palByName(house[1]);
  if (kind === 'corridor') pal = house ? palByName(house[1]) : B.pick(PALETTES);

  const rough = kind === 'store' || kind === 'cellar' || kind === 'attic' || kind === 'disused' || arch === 'workshop' || arch === 'rustic' || arch === 'herbarium';
  let wood = r.pick(pal.woods), wood2 = r.pick(pal.woods);
  if (kind === 'store' || kind === 'cellar') wood = r.pick(['raw', 'oak', 'pine', 'grey', 'dark']);
  if (kind === 'disused' || kind === 'attic') wood = r.pick(['grey', 'raw', 'dark', 'oak']);
  if (arch === 'workshop' || arch === 'herbarium') wood = r.pick(['raw', 'light', 'oak', 'pine']);
  if (arch === 'rustic') wood = r.pick(['honey', 'oak', 'light']);
  if (kind === 'classroom' && r() < 0.08) wood = r.pick(['green', 'blue', 'red']);
  if (wood === 'ebony' && kind === 'classroom') wood = 'dark';

  const dimK = kind === 'store' || kind === 'cellar' || kind === 'attic';
  p = {
    kind, arch, pal, wood, wood2, rough,
    dens: r.range(0.8, 1.25), mess: r.range(0.15, 0.95),
    rug: r.pick(['persian', 'persian', 'carpet', 'carpet', 'carpet', 'kilim', 'border', 'lattice', 'stripe']),
    emblem: r.int(0, 6), tail: r.int(0, 3),
    frame: r.pick(['filler_gilt', 'filler_gilt', 'walnut', 'ebony']),
    chair: r.pick(['f_chair', 'f_chair', 'f_chair_b', 'f_chair_d', 'f_stool']),
    stool: r.pick(['f_stool', 'f_stool_sq']),
    armchair: r.pick(['f_wing', 'f_wing', 'f_club']),
    lamp: r.pick(['f_lamp', 'f_banker']),
    stand: r.pick(['f_torchere', 'f_floorlamp']),
    plinth: r.pick(['f_plinth', 'f_plinth_r', 'f_plinth_d']),
    hearth: r.pick([null, null, 'trim_pale', 'trim_warm', 'trim_dark', 'marble_dark', 'filler_marble']),
    mood: kind === 'disused' ? 'dark' : dimK ? 'dim' : 'lit',
    worn: kind === 'disused' || kind === 'attic',
    budget: clamp(20000 + S.area * 150, 26000, 46000),
    moon: r() < 0.3,
    seed: r(),
  };
  if (kind !== 'classroom' && p.chair === 'f_stool') p.chair = r.pick(['f_chair_c', 'f_chair_b', 'f_chair']);
  if ((kind === 'office' || kind === 'quarters' || kind === 'gallery') && r() < 0.4) p.chair = 'f_chair_c';
  if (kind === 'quarters' || arch === 'parlour' || arch === 'lounge') p.lamp = 'f_lamp';
  // lighting character
  const L = {
    classroom: ['ring', 'ring', 'wheel', 'tier', 'lanterns', 'float'], office: ['tier', 'drum', 'ring', 'orbs', 'sconce'], study: ['tier', 'drum', 'ring', 'orbs', 'float', 'wheel'],
    quarters: ['drum', 'tier', 'orbs', 'sconce3', 'wheel'], gallery: ['tier', 'orbs', 'ring', 'drum'], store: ['pendant', 'pendant', 'wall'], cellar: ['pendant', 'torch', 'lanterns'],
    disused: ['none', 'none', 'wall'], attic: ['pendant', 'none'], landing: ['torch', 'sconce', 'wall', 'ring', 'lanterns'], tower_room: ['ring', 'wheel', 'tier', 'lanterns', 'float', 'orbs'], corridor: ['wall', 'wall', 'wall', 'pendant'],
  }[kind];
  p.light = r.pick(L);
  p.wallLight = kind === 'corridor' ? rng('cw:' + S.building).pick(['torch', 'torch', 'sconce', 'lantern', 'sconce3']) : kind === 'landing' || S.underground ? r.pick(['torch', 'torch', 'lantern']) : dimK || kind === 'disused' ? r.pick(['lantern', 'torch']) : r.pick(['sconce', 'sconce3', 'sconce', 'torch']);
  if (kind === 'corridor') p.light = arch === 'scholarly' || arch === 'verdant' ? 'pendant' : rng('cl:' + S.building)() < 0.2 ? 'pendant' : 'wall';
  if (p.light === 'torch' || p.light === 'sconce' || p.light === 'sconce3') p.wallLight = p.light;
  if (S.underground) { p.wallLight = 'torch'; if (kind !== 'classroom') p.light = 'torch'; }
  if (arch === 'workshop' || arch === 'rustic') p.light = 'wheel';
  if (arch === 'alchemy') { p.light = r.pick(['lanterns', 'ring']); p.practical = 0.5; }
  if (arch === 'seance' || arch === 'mystic') { p.light = 'float'; p.lightCol = [1, 0.5, 0.3]; }
  if (arch === 'stars' || arch === 'orrery' || arch === 'observatory') { p.light = r.pick(['orbs', 'float']); p.lightCol = [0.85, 0.75, 0.7]; }
  if (arch === 'hideout' || arch === 'ritual' || arch === 'refuge') { p.mood = 'dim'; p.practical = 1; p.light = 'none'; }
  if (arch === 'repairs') { p.mood = 'dim'; p.light = 'pendant'; }
  if (arch === 'overgrown') p.lightCol = [0.8, 0.9, 0.7];
  if (kind === 'cellar') { p.maxLights = 7; p.practical = 0.6; }
  if (/slytherin/.test(S.building || '')) p.lightCol = [0.75, 0.9, 0.6];
  if (kind === 'landing') { p.maxLights = clamp(Math.round(S.area / 70) + 1, 2, 4); p.budget = 16000; }
  if (kind === 'corridor') p.budget = 18000;
  if (arch === 'boudoir') { p.light = p.seed < 0.5 ? 'drum' : 'tier'; p.wood = 'walnut'; p.dens = Math.max(p.dens, 1.1); p.stand = 'f_floorlamp'; }
  if (arch === 'alchemy' || arch === 'alchemist' || arch === 'apothecary' || arch === 'loft') p.breakSet = ['jar', 'bottle', 'flask'];
  if (dimK) { p.breakSet = ['bottle', 'jar', 'jug']; p.floorSet = ['f_stool', 'f_crate', 'cauldron', 'f_stool_sq']; }
  if (kind === 'disused') { p.breakSet = ['vase', 'bottle', 'jar']; p.floorSet = ['f_oldchair', 'tome', 'f_stool']; }
  if (kind === 'gallery') p.breakSet = ['f_amphora', 'vase'];
  cache.set(S.id, p);
  return p;
}
export function resetPlans() { cache.clear(); }

// ------------------------------------------------------------------ shell styling
const simple = (S) => !S.clipped && S.shape === 'rect';
export function styleHook(st, S) {
  if (!kindOf(S.kind) || S.outdoor || S.named) return;
  const p = planFor(S), r = rng(hashString('sty:' + S.id)), pal = p.pal, k = p.kind, a = p.arch;
  const stone = st.wall.startsWith('plaster') ? r.pick(['stone', 'stone_warm', 'stone_grey']) : st.wall;
  const inner = S.inner, span = Math.min(inner[2] - inner[0], inner[3] - inner[1]);
  const plaster = (t = pal.wall) => { st.wall = 'plaster_tint'; st.tint = mix(t, [0.8, 0.76, 0.7], 0.35); };
  const boards = () => r.pick(['boards', 'boards_dark', 'filler_boards_honey', 'boards']);
  const parquet = () => r.pick(['parquet', 'filler_parquet_dark', 'filler_parquet_light']);
  const timber = () => { st.ceiling = r.pick(['beams', 'beams', 'coffer']); };
  const vault = () => { if (simple(S) && span < 16) { st.ceiling = 'rib'; st.rise = clamp(span * 0.16, 1.2, 1.8); if (span > 9 && span <= 13.5) { const w = inner[2] - inner[0], d = inner[3] - inner[1], n = Math.max(1, Math.round(Math.max(w, d) / (span * 0.8))); if (w >= d) { st.nx = n; st.nz = 1; } else { st.nz = n; st.nx = 1; } } } else timber(); };
  if (S.underground) return;
  switch (k) {
    case 'classroom': {
      const v = r();
      if (a === 'workshop' || a === 'alchemy') { st.wall = r.pick([stone, 'rubble_warm', 'filler_brick', stone]); st.tint = [1, 1, 1]; st.dado = null; st.floor = r.pick(['flags', 'flags_small', 'flags_dark', 'boards_worn']); st.ceiling = 'beams'; }
      else if (a === 'herbarium') { if (r() < 0.6) plaster(); else { st.wall = 'rubble_warm'; st.tint = [1, 1, 1]; } st.dado = r() < 0.5 ? 'filler_panel_green' : null; st.floor = r.pick(['filler_tiles', 'flags_warm', 'flags_pale', 'flags_small']); st.ceiling = 'beams'; }
      else if (a === 'stars') { st.wall = r() < 0.5 ? 'filler_navy' : stone; st.tint = [1, 1, 1]; st.dado = 'filler_panel_blue'; st.floor = r.pick(['filler_parquet_dark', 'flags_dark', 'filler_checker2']); if (simple(S)) { st.ceiling = 'flat'; st.ceil = 'filler_sky'; } }
      else {
        if (v < 0.4) { plaster(); st.dado = r.pick([pal.panel, 'panel', 'panel_dark']); st.dadoH = r.pick([1.1, 1.3, 1.5]); }
        else if (v < 0.55) { st.wall = r.pick(['plaster', 'plaster_ochre', 'plaster_white']); st.tint = [1, 1, 1]; st.dado = pal.panel; st.dadoH = 1.4; }
        else if (v < 0.68 && (a === 'music' || a === 'seminar' || a === 'seance' || a === 'lecture')) { st.wall = pal.damask; st.tint = [1, 1, 1]; st.dado = 'panel_dark'; st.dadoH = 1.5; st.reveal = 'trim_warm'; }
        else { st.wall = stone; st.tint = [1, 1, 1]; st.dado = r() < 0.5 ? r.pick(['panel', 'panel_dark', pal.panel]) : null; st.dadoH = r.pick([1.3, 1.8, 2.2]); }
        st.floor = r() < 0.6 ? boards() : r() < 0.5 ? parquet() : r.pick(['flags', 'flags_warm', 'flags_small', 'filler_tiles']);
        if (r() < 0.2 && (a === 'collegiate' || a === 'runes' || a === 'lecture' || a === 'scriptorium')) vault(); else timber();
      }
      if (a === 'seance') { st.wall = pal.damask; st.tint = [1, 1, 1]; st.reveal = 'trim_warm'; st.dado = 'panel_dark'; }
      if (st.wall.startsWith('filler_wall')) st.boards = 'plaster';
      if (st.wall === 'filler_navy') st.reveal = 'trim_dark';
      if (a === 'practice') { st.wall = stone; st.tint = [1, 1, 1]; st.floor = r.pick(['flags', 'boards_worn', 'filler_checker']); }
      st.beamBay = r.range(3, 4.4); st.cell = r.range(1.8, 2.8);
      if (r() < 0.3) st.beams = r.pick(['oak', 'walnut', 'wood_grey']);
      break;
    }
    case 'office': case 'study': case 'quarters': {
      const v = r();
      if (a === 'rustic' || a === 'bachelor' && v < 0.5) { st.wall = r.pick(['rubble_warm', stone, 'plaster_ochre']); st.tint = [1, 1, 1]; st.dado = r() < 0.4 ? 'panel' : null; st.floor = r.pick(['boards', 'boards_worn', 'flags_warm']); st.ceiling = 'beams'; }
      else if (a === 'infirmary') { st.wall = 'plaster_white'; st.tint = [0.95, 0.95, 0.92]; st.dado = 'filler_panel_honey'; st.dadoH = 1.1; st.floor = r.pick(['filler_boards_honey', 'flags_pale']); st.ceiling = 'beams'; }
      else {
        if (v < 0.35 || a === 'boudoir') { st.wall = pal.damask; st.tint = [1, 1, 1]; st.reveal = r.pick(['trim_warm', 'trim_pale', 'oak_dark']); }
        else if (v < 0.8 || k === 'quarters') { plaster(); if (k === 'quarters') st.tint = mul(mix(pal.wall, [0.8, 0.76, 0.7], 0.2), 0.85); }
        else { st.wall = stone; st.tint = [1, 1, 1]; }
        st.dado = r.pick([pal.panel, pal.panel, 'panel', 'panel_dark']); st.dadoH = k === 'quarters' ? r.pick([1.0, 1.2]) : r.pick([1.2, 1.5, 2.0, 2.6]);
        st.floor = r() < 0.5 ? parquet() : boards();
        st.ceiling = r.pick(k === 'quarters' ? ['beams', 'coffer', 'flat', 'beams'] : ['beams', 'coffer', 'coffer']);
        if (k === 'study' && r() < 0.15) vault();
        if (a === 'boudoir') { st.ceiling = 'coffer'; st.dado = 'panel'; st.dadoH = 1.2; }
      }
      if (a === 'astronomer' && simple(S)) { st.ceiling = 'flat'; st.ceil = 'filler_sky'; }
      if (st.wall.startsWith('filler_wall')) st.boards = 'plaster';
      if (st.ceiling === 'flat' && st.ceil === 'vault') { st.ceil = 'plaster'; st.ceilTint = [0.85, 0.8, 0.72]; }
      st.cell = r.range(1.6, 2.6); st.beamBay = r.range(2.8, 4);
      break;
    }
    case 'gallery': {
      const v = r();
      if (a === 'paintings' || a === 'tapestries' || v < 0.4) { st.wall = r() < 0.7 ? pal.damask : 'plaster_tint'; st.tint = st.wall === 'plaster_tint' ? mul(pal.wall, 0.8) : [1, 1, 1]; st.reveal = 'trim_pale'; st.dado = r.pick(['panel_dark', pal.panel]); st.dadoH = 1.0; }
      else { st.wall = r.pick([stone, 'stone_pale', 'plaster']); st.tint = [1, 1, 1]; st.dado = r() < 0.4 ? 'panel_dark' : null; }
      st.floor = r.pick(['filler_checker', 'filler_checker2', 'parquet', 'filler_parquet_dark', 'flags_pale', 'marble_floor']);
      if (r() < 0.5) vault(); else st.ceiling = 'coffer';
      break;
    }
    case 'store':
      st.wall = r.pick(['rubble', 'rubble_warm', stone, 'filler_brick', 'plaster_grey']); st.floor = r.pick(['flags_small', 'boards_worn', 'flags', 'filler_boards_grey', a === 'mason' ? 'earth' : 'flags_warm']);
      if (a === 'archive' || a === 'curios') { st.wall = r.pick([stone, 'plaster']); st.floor = 'boards'; }
      st.ceiling = 'beams'; st.beams = r.pick(['oak_dark', 'oak', 'wood_grey']);
      break;
    case 'disused': {
      st.wall = r.pick(['plaster_grey', 'plaster_grey', stone, 'rubble', 'plaster']); st.tint = r.pick([[0.8, 0.78, 0.74], [0.72, 0.74, 0.74], [0.85, 0.8, 0.72]]);
      st.floor = r.pick(['boards_worn', 'filler_boards_grey', 'flags', 'boards_dark']);
      st.dado = r() < 0.4 ? 'filler_panel_grey' : null; st.dadoH = 1.3;
      st.ceiling = r.pick(['beams', 'beams', 'flat']); st.beams = r.pick(['wood_grey', 'oak_dark']);
      if (r() < 0.2) vault();
      if (a === 'scorched') { st.tint = [0.5, 0.47, 0.45]; st.floorTint = [0.55, 0.52, 0.5]; st.ceilTint = [0.5, 0.5, 0.5]; st.floor = 'flags_dark'; }
      if (a === 'shrouded' && r() < 0.6) { st.wall = pal.damask; st.tint = [0.6, 0.58, 0.55]; st.reveal = 'trim'; st.floor = 'filler_parquet_dark'; st.dado = 'panel_dark'; }
      if (a === 'overgrown') { st.wall = r.pick(['rubble', stone]); st.floor = r.pick(['flags', 'earth']); st.dado = null; }
      if (a === 'flooded' || a === 'collapse') { st.floor = r.pick(['flags', 'flags_dark']); st.wall = r.pick(['rubble', stone]); st.dado = null; }
      break;
    }
    case 'tower_room': case 'landing': {
      if (k === 'tower_room') {
        st.floor = r.pick(['boards', 'boards_dark', 'flags_warm', 'filler_boards_honey', st.floor]);
        if (a === 'observatory' || a === 'orrery') { if (S.shape === 'round') { st.ceiling = 'dome'; st.ceil = 'filler_sky'; } st.floor = r.pick(['filler_parquet_dark', 'flags_dark']); }
        if ((a === 'retreat' || a === 'solar' || a === 'conservatory') && r() < 0.5) plaster();
      } else if (r() < 0.25) st.floor = r.pick(['boards', 'flags_small', 'filler_tiles']);
      break;
    }
    default: break;
  }
  if (S.shape === 'round' && !['dome', 'radial', 'flat', 'cone'].includes(st.ceiling)) st.ceiling = 'dome';
}

export function lookHook(L, S) {
  if (!kindOf(S.kind) || S.outdoor || S.named) return;
  const p = planFor(S), k = p.kind, a = p.arch;
  const hasWin = L.day > 0.05;
  if (k === 'corridor' || k === 'landing') {
    L.bounce = mul(L.bounce, 0.75); L.base = [0.008, 0.009, 0.013];
    if (S.area > 200) L.haze = 0.004;
    return;
  }
  const warm = [0.085, 0.052, 0.03];
  if (p.mood === 'lit') {
    L.bounce = mix(warm, mul(p.pal.a, 0.35), 0.15);
    L.min = Math.max(L.min, 0.3);
    L.base = [0.008, 0.009, 0.013];
    L.topFall = 0.55; L.grime = 0.4;
    if (hasWin) L.day = clamp(L.day * 1.25, 0.14, 0.45);
    if (k === 'quarters' && a !== 'infirmary') { L.bounce = mul(L.bounce, 0.8); L.day *= 0.8; L.topFall = 0.45; }
    if (S.area > 220) L.haze = 0.003;
  } else if (p.mood === 'dim') {
    L.bounce = [0.06, 0.04, 0.026]; L.min = Math.max(L.min, 0.3); L.base = [0.01, 0.011, 0.015]; L.grime = 0.85; L.topFall = 0.5;
    if (S.area > 200) L.haze = 0.006;
  } else {
    L.bounce = [0.04, 0.032, 0.028]; L.min = Math.max(L.min, 0.3); L.base = [0.016, 0.019, 0.026]; L.fill = [0.006, 0.008, 0.012]; L.grime = 1; L.topFall = 0.5; L.haze = 0.008;
    if (hasWin) L.day = clamp(L.day * 1.3, 0.16, 0.45);
  }
  if (a === 'stars' || a === 'observatory' || a === 'orrery' || a === 'astronomer') { L.bounce = [0.05, 0.04, 0.04]; L.fill = [0.006, 0.009, 0.02]; }
  if (a === 'seance' || a === 'mystic') { L.bounce = [0.09, 0.035, 0.025]; L.day *= 0.5; L.haze = 0.012; }
  if (a === 'alchemy' || a === 'alchemist') { L.fill = [0.003, 0.006, 0.004]; L.haze = 0.006; }
  if (a === 'herbarium' || a === 'conservatory' || a === 'studio') { if (hasWin) L.day = Math.min(0.5, L.day * 1.3 + 0.05); L.grime = 0.3; }
  if (a === 'overgrown') { L.fill = [0.006, 0.012, 0.006]; L.damp = 0.3; }
  if (a === 'flooded') { L.damp = 0.8; L.fill = [0.005, 0.01, 0.012]; L.haze = 0.014; }
  if (a === 'ritual') { L.fill = [0.008, 0.006, 0.012]; L.haze = 0.012; }
  if (a === 'scorched') L.haze = 0.012;
  if (k === 'attic') { L.day = Math.max(L.day, 0.08); L.haze = 0.008; L.base = [0.012, 0.012, 0.014]; L.bounce = [0.07, 0.05, 0.035]; }
}
