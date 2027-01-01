// Bilingual vocabulary. Chinese first, English second.
import { pretty, hasCJK } from './util.js';
import { tr } from '../../i18n/lang.js';

export const MODES = [
  { id: 'cinematic', zh: '观览', en: 'Cinematic', dzh: '镜头自行漫游城堡与群山', den: 'A drifting tour of the world' },
  { id: 'explore', zh: '漫步', en: 'Explore', dzh: '以双脚走进城堡', den: 'Walk the castle on foot' },
  { id: 'fly', zh: '飞行', en: 'Fly', dzh: '骑上扫帚掠过高塔', den: 'Take to the air on a broom' },
  { id: 'owl', zh: '化枭', en: 'Owl', dzh: '借一只猫头鹰的眼睛', den: 'See through an owl’s eyes' },
  { id: 'director', zh: '执镜', en: 'Director', dzh: '调校镜头，编排运镜', den: 'Compose shots and camera moves' },
  { id: 'timelapse', zh: '流年', en: 'Time Lapse', dzh: '一日、一周、一年匆匆而过', den: 'Watch a day, a week or a year pass' },
  { id: 'freeze', zh: '凝时', en: 'Freeze', dzh: '万物静止，唯你可行', den: 'Stop the world and wander' },
  { id: 'sandbox', zh: '造境', en: 'Sandbox', dzh: '拨动四季、风雨与魔法', den: 'Shape seasons, weather and events' },
];
export const FREE_CAM = { id: 'free', zh: '游魂', en: 'Free Camera', dzh: '不受拘束，穿墙越壁', den: 'Unconstrained camera, through anything' };

export const HOUSES = {
  gryffindor: { zh: '格兰芬多', en: 'Gryffindor', color: '#8e2a22', color2: '#c9a24a' },
  slytherin: { zh: '斯莱特林', en: 'Slytherin', color: '#2c5a43', color2: '#a9aea8' },
  ravenclaw: { zh: '拉文克劳', en: 'Ravenclaw', color: '#2b4370', color2: '#a8773f' },
  hufflepuff: { zh: '赫奇帕奇', en: 'Hufflepuff', color: '#b08a2c', color2: '#2a241c' },
};

export const WEATHER = {
  clear: ['晴朗', 'Clear'], partlycloudy: ['疏云', 'Partly cloudy'], cloudy: ['多云', 'Cloudy'], fog: ['浓雾', 'Fog'],
  overcast: ['阴天', 'Overcast'], rain: ['小雨', 'Rain'], storm: ['暴雨', 'Storm'], thunderstorm: ['雷暴', 'Thunderstorm'],
  afterrain: ['雨后初晴', 'After rain'], snow: ['小雪', 'Snow'], blizzard: ['暴风雪', 'Blizzard'], aftersnow: ['雪后清晨', 'After snow'],
  starry: ['星空', 'Starry'], moonlit: ['月夜', 'Moonlit'], custom: ['自定义', 'Custom'],
};
export const SEASONS = { spring: ['春', 'Spring'], summer: ['夏', 'Summer'], autumn: ['秋', 'Autumn'], winter: ['冬', 'Winter'] };
export const WEEKDAYS = [['星期一', 'Monday'], ['星期二', 'Tuesday'], ['星期三', 'Wednesday'], ['星期四', 'Thursday'], ['星期五', 'Friday'], ['星期六', 'Saturday'], ['星期日', 'Sunday']];

export const SPELLS = {
  lumos: ['荧光闪烁', 'Lumos'], nox: ['诺克斯', 'Nox'], incendio: ['火焰熊熊', 'Incendio'], accio: ['飞来咒', 'Accio'],
  levioso: ['漂浮咒', 'Levioso'], reparo: ['恢复如初', 'Reparo'], alohomora: ['阿拉霍洞开', 'Alohomora'], patronus: ['呼神护卫', 'Patronus'],
  ventus: ['旋风咒', 'Ventus'], tempestas: ['呼风唤雨', 'Tempestas'], lumina: ['流萤', 'Lumina'], runes: ['符文', 'Runes'], shield: ['避雨咒', 'Pluvia Ward'],
};

const PLACES = {
  // rooms
  great_hall: '大礼堂', entrance_hall: '门厅', kitchens: '厨房', high_table_chamber: '礼堂侧室', stair_well: '大楼梯',
  filch_office: '管理员办公室', staff_room: '教工休息室', mcgonagall_study: '副校长书房', myrtle_bathroom: '废弃的女生盥洗室',
  forbidden_corridor: '禁区走廊', forbidden_corridor_room: '活板门密室', erised_classroom: '藏镜的空教室', prefects_bathroom: '级长盥洗室',
  arithmancy_classroom: '算术占卜教室', ror_corridor: '有求必应屋走廊', fat_lady_corridor: '通往格兰芬多的走廊', astronomy_classroom: '天文课教室',
  headmaster_office: '校长办公室', owlery: '猫头鹰棚', divination_classroom: '占卜课教室', clock_room: '钟机室', belfry: '钟楼顶',
  history_classroom: '魔法史教室', charms_corridor: '魔咒课走廊', charms_classroom: '魔咒课教室', flitwick_office: '魔咒课教师办公室',
  matron_office: '校医办公室', hospital_wing: '校医院', transfiguration_classroom: '变形术教室', dada_office: '黑魔法防御术教师办公室',
  dada_classroom: '黑魔法防御术教室', hero_study: '窗边书房', library: '图书馆', restricted_section: '禁书区', classroom_eleven: '第十一教室',
  muggle_studies: '麻瓜研究教室', east_wing_corridor: '东翼走廊', runes_classroom: '古代如尼文教室', trophy_room: '奖品陈列室',
  armour_gallery: '盔甲长廊', antechamber: '新生等候室', kitchen_stair_foot: '厨房楼梯口', kitchen_corridor: '厨房走廊', kitchen_lobby: '厨房前厅',
  cellars: '城堡地窖', barrel_recess: '木桶壁龛', hufflepuff_passage: '泥土通道', hufflepuff_burrow: '獾穴通道', dungeon_stair_foot: '地牢楼梯口',
  dungeon_corridor: '地牢通道', dungeon_corridor_s: '南地牢通道', potions_classroom: '魔药课教室', potions_office: '魔药课教师办公室',
  potions_store: '私人药材储藏室', dungeon_hall: '宽敞的地牢', dungeon_classroom_1: '第五地牢', dungeon_classroom_2: '地下教室',
  dungeon_2: '第二地牢', dungeon_3: '第三地牢', dungeon_4: '第四地牢', undercroft_vault: '创始者地窖', deep_stair_foot: '长阶尽头',
  slytherin_threshold: '潮湿的空墙', slytherin_passage_w: '西侧宿舍通道', slytherin_passage_e: '东侧宿舍通道', chamber_of_secrets: '密室',
  astronomy_deck: '天文塔顶', ror_secret_library: '有求必应屋 · 秘藏书库', ror_training_room: '有求必应屋 · 训练大厅',
  ror_hidden_warehouse: '有求必应屋 · 藏物之库', ror_fireside_lounge: '有求必应屋 · 炉边避风处', ror_star_chamber: '有求必应屋 · 观星室',
  // buildings
  entrance_block: '门楼', keep: '主堡', stair_tower: '阶梯塔', hall_chamber: '教师席侧室', astronomy_tower: '天文塔', gryffindor_tower: '格兰芬多塔',
  headmaster_tower: '校长塔', ravenclaw_tower: '拉文克劳塔', west_tower: '西塔', north_tower: '北塔', bell_tower: '钟楼', charms_range: '西楼',
  southwest_range: '变形术楼', cross_range: '防御术楼', muniment_tower: '文书塔', scriptorium: '古缮写室', chapter_house: '古议事厅',
  cloister_south: '南回廊楼', cloister_link: '厨梯侧翼', library_wing: '藏书楼', lake_tower: '临湖塔', slytherin_bastion: '蛇堡',
  bastion_bridge_range: '蛇堡廊桥', east_north_range: '长廊楼', east_range: '东翼', east_south_range: '学者楼', southeast_tower: '守望塔',
  north_range: '北楼', northeast_range: '瓮城楼', postern_range: '便门楼', northeast_tower: '蓟花塔', infirmary_annex: '药草塔',
  northwest_turret_tower: '创始者瞭望塔', kitchens_yard_range: '酿造坊', chancery_tower: '掌玺塔', armoury: '武备楼', bridge_tower: '桥门塔',
  far_gate_tower: '远门塔', outer_hall: '档案厅', sentinel_tower: '哨塔', outer_south: '施济院', outer_north: '迎宾馆', outer_north_tower: '鸦塔',
  lantern_tower: '灯塔', lower_west_tower: '鸥塔', lower_west_range: '崖下回廊', lower_mid_tower: '鸬鹚塔', lower_east_range: '望水廊',
  water_gate_tower: '港哨塔', slytherin_vault: '沉水拱窖', badger_sett: '獾穴',
  // grounds
  front_steps: '正门石阶', front_doors: '橡木大门', player_spawn: '正门前', front_lawn: '门前草坪', flying_lawn: '飞行草坪', vegetable_patch: '菜地',
  greenhouses: '温室', whomping_willow: '打人柳', hagrid_hut: '猎场看守小屋', pumpkin_patch: '南瓜地', paddock: '围场', quidditch_pitch: '魁地奇球场',
  beech_tree: '湖畔山毛榉', white_tomb: '白墓', shore_walk: '西岸湖滨', gates: '飞翼野猪校门',
  courtyard: '中庭', west_court: '西庭', herb_court: '药圃', lower_court: '井院', north_court: '北校场', lake_terrace: '观湖台', outer_ward: '外堡庭院',
  forbidden_forest: '禁林', forest_fork: '林中岔路', unicorn_glade: '独角兽林间地', centaur_glade: '马人空地', acromantula_hollow: '蜘蛛洼地',
  thestral_grove: '夜骐林', ancient_tree: '古橡',
  hogsmeade: '霍格莫德', three_broomsticks: '三把扫帚', honeydukes: '蜂蜜公爵', hogs_head: '猪头酒吧', post_office: '邮局', shrieking_shack: '尖叫棚屋',
  hogsmeade_station: '霍格莫德车站', station_platform: '霍格莫德站台', boat_landing: '渡船码头', boat_start: '渡船起点', glen_viaduct: '幽谷高架桥',
  black_lake: '黑湖', raven_head: '渡鸦岬', gorge: '深潭峡谷', harbour: '地下码头', harbour_landing: '地下码头', harbour_mouth: '码头洞口', harbour_exit: '码头出口',
  castle: '霍格沃茨', hogwarts: '霍格沃茨', highlands: '苏格兰高地',
  merpeople_village: '人鱼村落', squid_lair: '巨乌贼巢穴', weed_forest: '水草林', weed_forest_east: '东水草林', shallows_west: '西浅滩',
  reed_beds_west: '西芦苇荡', reed_beds_east: '东芦苇荡', slytherin_window_deep: '窗下深潭',
  linn_falls: '深潭瀑布', cistern_fall: '蓄水池瀑布', south_burn_falls: '白驹瀑布', west_burn_falls: '银线瀑布',
  gorge_bridge: '深潭桥', high_bridge: '高桥', bridge_link: '门道', drove_bridge: '古牧道桥', coach_bridge: '国王桥', forest_bridge: '林人桥',
  marble_stair: '大理石楼梯', changing_rooms: '更衣室', broomshed: '扫帚棚', lawn_east: '东侧草坪', flying_meadow: '飞行草场',
  // viewpoints
  establishing: '隔湖望堡', lake: '湖上', lake_low: '贴水而行', aerial: '西南鸟瞰', aerial_north: '东北鸟瞰', front: '正门远眺',
  west: '西望', east: '东望', cliff: '悬崖之下', top: '俯瞰全图', far_peak: '远峰', grounds_west: '西侧场地', pitch: '球场上空',
  headland: '渡鸦岬', summit: '天文塔顶远眺', great_hall_ceiling: '仰望魔法穹顶', study_desk: '窗边书桌',
  s1_start: '黑湖之上 · 启程', s1_reveal: '黑湖之上 · 揭幕', s1_rise: '黑湖之上 · 升空', s2_doors: '万烛星河 · 入门', s2_candles: '万烛星河 · 烛间',
  s2_sky: '万烛星河 · 穹顶', s3_approach: '暴风雪中的城堡', s3_window: '风雪中的暖窗', s4_bottom: '魔法楼梯的觉醒', s4_mid: '楼梯井中段',
  s4_exit: '飞出高窗', s4_clouds: '云海之上', s5_year: '霍格沃茨的一年',
};

const KINDS = {
  hall: '大厅', kitchen: '厨房', antechamber: '前厅', stairwell: '楼梯井', landing: '楼梯平台', corridor: '走廊', store: '储藏室',
  classroom: '教室', office: '办公室', study: '书房', disused: '废弃教室', quarters: '教工宿舍', staff: '教工室', gallery: '长廊',
  bathroom: '盥洗室', secret: '密室', tower_room: '塔室', common: '公共休息室', dorm: '宿舍', owlery: '猫头鹰棚', belfry: '钟室',
  attic: '阁楼', hospital: '病房', library: '藏书室', cellar: '地窖', deck: '露台', magic: '魔法空间',
};
const NUM = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
export const zhNum = (n) => (n <= 10 ? NUM[n] : n < 20 ? '十' + NUM[n - 10] : n < 100 ? NUM[Math.floor(n / 10)] + '十' + (n % 10 ? NUM[n % 10] : '') : String(n));

export function floorName(f) {
  if (f === 0) return ['地面层', 'Ground floor'];
  if (f > 0) return [`第${zhNum(f)}层`, `Floor ${f}`];
  return ({ '-1': ['地下一层', 'Basement'], '-2': ['地牢层', 'Dungeons'], '-3': ['深层地牢', 'Deep dungeons'], '-4': ['湖下层', 'Beneath the lake'], '-5': ['深渊', 'The depths'] })[f] || [`地下${-f}层`, `Level ${f}`];
}

export function placeZh(id) {
  if (!id) return null;
  id = String(id).replace(/^ext:/, '');
  if (PLACES[id]) return PLACES[id];
  id = id.replace(/^(lake_|bridge_)/, '');
  if (PLACES[id]) return PLACES[id];
  let m = /^(gryffindor|slytherin|ravenclaw|hufflepuff)_common$/.exec(id);
  if (m) return HOUSES[m[1]].zh + '公共休息室';
  m = /^(gryffindor|slytherin|ravenclaw|hufflepuff)_dorm_(\d+)$/.exec(id);
  if (m) return `${HOUSES[m[1]].zh}${zhNum(+m[2])}年级宿舍`;
  m = /^greenhouse_(\d)$/.exec(id);
  if (m) return `第${zhNum(+m[1])}温室`;
  return null;
}

/** [zh, en] for a room record. */
export function roomName(r) {
  if (!r) return ['', ''];
  const en = r.name || pretty(r.id);
  const given = r.nameZh || r.zh || r.name_zh;
  if (given) return [given, en];
  if (hasCJK(en)) return splitBi(en);
  const zh = placeZh(r.id);
  if (zh) return [zh, en];
  const b = placeZh(r.building), k = KINDS[r.kind] || '房间';
  return [b ? `${b} · ${k}` : k, en];
}

export function placeName(id, en) {
  const zh = placeZh(id);
  en = en || pretty(id);
  if (zh) return [zh, en];
  return splitBi(en);
}

/** Split a mixed '开门 Open' style string into [zh, en]. */
export function splitBi(s) {
  if (Array.isArray(s)) return [s[0] ?? '', s[1] ?? ''];
  if (s && typeof s === 'object') return [s.zh || s.cn || s['zh-CN'] || s.zh_CN || s.en || '', s.zh || s.cn || s['zh-CN'] ? s.en || '' : ''];
  s = String(s ?? '').trim();
  if (!hasCJK(s)) return [s, ''];
  const bar = s.indexOf(' | ');
  if (bar > 0) { const a = s.slice(0, bar).trim(), b = s.slice(bar + 3).trim(); if (hasCJK(a) && !hasCJK(b)) return [a, b]; if (hasCJK(b) && !hasCJK(a)) return [b, a]; }
  let m = /^([^\u3400-\u9fff]*[\u3400-\u9fff][^A-Za-z]*?)\s*[|/·—–\-:(（]?\s*([A-Za-z][^()（）]*)[)）]?$/.exec(s);
  if (m && !hasCJK(m[2])) return [m[1].trim(), m[2].trim()];
  m = /^([A-Za-z][^\u3400-\u9fff]*?)\s*[|/·—–\-:(（]?\s*([\u3400-\u9fff][^A-Za-z]*)[)）]?$/.exec(s);
  if (m) return [m[2].trim(), m[1].trim()];
  m = /^([^A-Za-z]*[\u3400-\u9fff][^A-Za-z]*?)\s*[|/·—–]?\s+([A-Za-z][^\u3400-\u9fff]*)$/.exec(s);
  if (m) return [m[1].trim(), m[2].trim()];
  return [s, ''];
}
/** The one string to show for a pair, in the current interface language. */
export function one(zh, en) {
  if (zh && typeof zh === 'object') [zh, en] = splitBi(zh);
  else if (!en && zh && hasCJK(zh) && /[A-Za-z]{2}/.test(zh)) [zh, en] = splitBi(zh);
  if (en && hasCJK(en) && !hasCJK(zh)) [zh, en] = [en, zh];
  return tr(zh, en);
}

const WORDS = {
  // states & activities
  idle: '闲立', walk: '行走', walking: '行走', run: '奔跑', running: '奔跑', sneak: '潜行', sneaking: '潜行', sit: '坐着', sitting: '坐着', seated: '就座',
  eat: '用餐', eating: '用餐', talk: '交谈', talking: '交谈', chat: '闲聊', chatting: '闲聊', listen: '倾听', listening: '倾听', read: '阅读', reading: '阅读',
  write: '书写', writing: '书写', cast: '施咒', casting: '施咒', cheer: '欢呼', lookup: '仰望', sleep: '睡觉', sleeping: '睡觉', asleep: '熟睡',
  wake: '起床', waking: '起床', wake_up: '起床', fly: '飞行', flying: '飞行', grumble: '抱怨', wait: '等待', waiting: '等待', teach: '授课', teaching: '授课',
  receive: '收取信件', shield: '施咒避雨', cower: '冒雨奔走', watch: '观看', watching: '观看', tend: '劳作', travel: '赶路', travelling: '赶路',
  traveling: '赶路', moving: '移动中', goto: '前往', go: '前往', commute: '赶路', commuting: '赶路', wander: '闲逛', wandering: '闲逛',
  breakfast: '早餐', lunch: '午餐', dinner: '晚餐', supper: '晚餐', feast: '晚宴', meal: '用餐', banquet: '晚宴',
  lesson: '上课', lessons: '上课', class: '上课', classes: '上课', lecture: '听课', study: '自习', studying: '自习', homework: '写作业',
  break: '课间休息', recess: '课间休息', free: '自由活动', free_time: '自由活动', freetime: '自由活动', leisure: '消遣', relax: '休息', relaxing: '休息', rest: '休息', resting: '休息',
  patrol: '巡逻', patrolling: '巡逻', practice: '练习', practise: '练习', practicing: '练习', practising: '练习', magic_practice: '练习魔法', duel: '决斗练习', duelling: '决斗练习',
  quidditch: '魁地奇训练', quidditch_practice: '魁地奇训练', quidditch_training: '魁地奇训练', flying_lesson: '飞行课', flying_training: '飞行训练', flight: '飞行',
  stroll: '散步', strolling: '散步', lake_walk: '湖边散步', socialise: '交际', socialize: '交际', socialising: '交际', socializing: '交际', social: '交际',
  mail: '收取猫头鹰邮件', post: '收取猫头鹰邮件', owl_post: '收取猫头鹰邮件', owlpost: '收取猫头鹰邮件',
  explore: '探索', exploring: '探索', mischief: '偷偷探险', sneak_out: '夜游', curfew: '宵禁', bed: '就寝', bedtime: '就寝', dorm: '回宿舍',
  flee: '躲避', fleeing: '躲避', shelter: '避雨', sheltering: '避雨', gather: '聚集', gathering: '聚集', work: '工作', working: '工作', chores: '杂务',
  stargaze: '观星', stargazing: '观星', detention: '关禁闭', common_room: '在休息室', lounge: '闲坐', lounging: '闲坐', hangout: '闲聚', hang_out: '闲聚',
  blocked: '受阻', reroute: '改道', rerouting: '改道', activity: '活动', arrived: '已到达', follow: '跟随', following: '跟随', staged: '场景中',
  // subjects
  arithmancy: '算术占卜', astronomy: '天文学', divination: '占卜学', history: '魔法史', history_of_magic: '魔法史', charms: '魔咒学', transfiguration: '变形术',
  dada: '黑魔法防御术', defence: '黑魔法防御术', defense: '黑魔法防御术', muggle_studies: '麻瓜研究', runes: '古代如尼文', ancient_runes: '古代如尼文',
  potions: '魔药学', herbology: '草药学', care: '保护神奇生物', care_of_magical_creatures: '保护神奇生物', creatures: '保护神奇生物', general: '通识课',
  // roles
  student: '学生', prefect: '级长', head_boy: '男生学生会主席', head_girl: '女生学生会主席', headmaster: '校长', headmistress: '校长', professor: '教授',
  teacher: '教师', staff: '教职工', caretaker: '管理员', gamekeeper: '猎场看守', librarian: '图书管理员', matron: '校医', healer: '校医', nurse: '校医',
  coach: '飞行教练', instructor: '教员', ghost: '幽灵', witch: '女巫', seeker: '找球手', chaser: '追球手', keeper: '守门员', beater: '击球手',
  groundsman: '园丁', porter: '门房', steward: '管事', clerk: '文书', captain: '队长',
  // owl states
  tawny: '灰林鸮', barn: '仓鸮', snowy: '雪鸮', eagle: '雕鸮', screech: '角鸮', brown: '褐林鸮', posed: '静立',
  perch: '栖息', perched: '栖息', perching: '栖息', roost: '栖息', roosting: '栖息', preen: '梳理羽毛', preening: '梳理羽毛', glide: '滑翔', gliding: '滑翔',
  soar: '翱翔', soaring: '翱翔', flap: '振翅', flapping: '振翅', takeoff: '起飞', take_off: '起飞', taking_off: '起飞', land: '降落', landing: '降落',
  deliver: '送信', delivering: '送信', delivery: '送信', carry: '送信', carrying: '送信', return: '归巢', returning: '归巢', home: '归巢', homing: '归巢',
  hunt: '捕猎', hunting: '捕猎', circle: '盘旋', circling: '盘旋', dive: '俯冲', diving: '俯冲', cruise: '巡飞', cruising: '巡飞', roam: '游荡', roaming: '游荡',
  possessed: '附身', controlled: '受控', flyby: '掠过', approach: '接近', approaching: '接近', drop: '投递', dropping: '投递', transit: '飞行途中', outbound: '外出', inbound: '归来',
  // moods
  exploration: '探索', explore_mood: '探索', night: '夜晚', wonder: '惊叹', tension: '紧张', reveal: '揭幕', silence: '静默', auto: '随境',
};

const key = (s) => String(s).trim().toLowerCase().replace(/[\s\-]+/g, '_');

/** Translate a short token or phrase from another service. Returns [zh, en]. */
export function word(s) {
  if (s === null || s === undefined || s === '') return ['', ''];
  if (typeof s === 'object') return splitBi(s);
  s = String(s);
  if (hasCJK(s)) return splitBi(s);
  const k = key(s);
  const en = /[A-Z ]/.test(s) && !s.includes('_') ? s : pretty(s);
  if (WORDS[k]) return [WORDS[k], en];
  const p = placeZh(k);
  if (p) return [p, en];
  if (HOUSES[k]) return [HOUSES[k].zh, HOUSES[k].en];
  // "going to breakfast", "walk_to_library", "lesson:potions"
  const m = /^(?:going|go|goto|walking|walk|heading|head|travel(?:l?ing)?|moving|move|to|attend(?:ing)?|at|in|for)[ _]+(?:to[ _]+)?(?:the[ _]+)?(.+)$/i.exec(s);
  if (m) {
    const t = key(m[1]), z = WORDS[t] || placeZh(t);
    if (z) return ['前往' + z, en];
  }
  const parts = k.split(/[:/|>]/).map((x) => x.trim()).filter(Boolean);
  if (parts.length > 1) {
    const z = parts.map((x) => WORDS[x] || placeZh(x));
    if (z.every(Boolean)) return [z.join(' · '), en];
  }
  const toks = k.split('_');
  if (toks.length > 1) {
    for (let i = 1; i < toks.length; i++) {
      const a = toks.slice(0, i).join('_'), b = toks.slice(i).join('_');
      const za = WORDS[a] || placeZh(a), zb = WORDS[b] || placeZh(b);
      if (za && zb) return [`${za} · ${zb}`, en];
    }
  }
  return [en, ''];
}

export const weatherName = (w) => WEATHER[w] || [pretty(w), ''];
export const seasonName = (s) => SEASONS[s] || [pretty(s), ''];
export const spellName = (s) => SPELLS[s] || [pretty(s), ''];

export const ACTIONS = {
  use: ['使用', 'Use'], open: ['打开', 'Open'], close: ['关上', 'Close'], unlock: ['开锁', 'Unlock'], ignite: ['点燃', 'Light'],
  extinguish: ['熄灭', 'Put out'], read: ['阅读', 'Read'], sit: ['坐下', 'Sit'], talk: ['交谈', 'Talk'], inspect: ['查看', 'Inspect'],
  examine: ['查看', 'Examine'], knock: ['敲门', 'Knock'], enter: ['进入', 'Enter'], pull: ['拉动', 'Pull'], push: ['推动', 'Push'],
  press: ['按下', 'Press'], take: ['拿起', 'Take'], pick: ['拾取', 'Pick up'], ring: ['敲响', 'Ring'], toggle: ['拨动', 'Toggle'],
  activate: ['启动', 'Activate'], interact: ['互动', 'Interact'], look: ['端详', 'Look'], pet: ['抚摸', 'Pet'], touch: ['触碰', 'Touch'],
};
export const KIND_ACTIONS = {
  door: { open: ['开门', 'Open'], close: ['关门', 'Close'], use: ['推门', 'Use door'] },
  secret: { open: ['推开暗门', 'Open secret door'], close: ['合上暗门', 'Close'], use: ['探查', 'Investigate'], unlock: ['解开封印', 'Unlock'] },
  seat: { use: ['坐下', 'Sit'] }, book: { use: ['翻阅', 'Read'] }, container: { open: ['打开', 'Open'], close: ['合上', 'Close'], use: ['翻看', 'Search'] },
  switch: { use: ['扳动', 'Operate'] }, candle: { ignite: ['点亮蜡烛', 'Light candle'], extinguish: ['吹熄蜡烛', 'Snuff candle'] },
  boat: { use: ['上船', 'Board boat'] }, portrait: { use: ['交谈', 'Talk'] },
  torch: { ignite: ['点燃火把', 'Light torch'], extinguish: ['熄灭火把', 'Douse torch'] }, npc: { use: ['交谈', 'Talk'] },
};
