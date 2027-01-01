// Labels and presets for the overlay. Entries whose viewpoint is missing are skipped.

export const DEFAULTS = { view: 'establishing', time: 16.3, weather: 'partlycloudy', season: 'autumn' };

export const WEATHER = {
  clear: ['晴朗', 'Clear'], partlycloudy: ['疏云', 'Fair'], cloudy: ['多云', 'Cloudy'], overcast: ['阴天', 'Overcast'],
  fog: ['浓雾', 'Fog'], rain: ['小雨', 'Rain'], storm: ['暴雨', 'Storm'], thunderstorm: ['雷暴', 'Thunder'],
  afterrain: ['雨霁', 'After rain'], snow: ['小雪', 'Snow'], blizzard: ['暴雪', 'Blizzard'], aftersnow: ['雪霁', 'After snow'],
  starry: ['星空', 'Starry'], moonlit: ['月夜', 'Moonlit'],
};

export const SEASONS = { spring: ['春', 'Spring'], summer: ['夏', 'Summer'], autumn: ['秋', 'Autumn'], winter: ['冬', 'Winter'] };

// Hours are offsets from sunrise (r) or sunset (s), or absolute (h).
export const TIMES = [
  ['dawn', '晨', 'Dawn', 'r', 0.5], ['noon', '午', 'Noon', 'h', 12.5], ['golden', '暮', 'Golden', 's', -0.8],
  ['dusk', '昏', 'Dusk', 's', 0.45], ['night', '夜', 'Night', 'h', 22.5],
];

// [id, 中文, English, alternatives...]
export const VIEWS = [
  ['景致', 'Vistas', [
    ['establishing', '隔湖望堡', 'Over the lake'], ['lake_low', '贴水而行', 'Low on the water'], ['s1_reveal', '黑湖揭幕', 'Black Lake reveal'],
    ['s5_year', '四季之景', 'Four seasons'], ['aerial', '西南鸟瞰', 'Aerial'], ['west', '西望城堡', 'From the west'],
    ['east', '东望城堡', 'From the east'], ['castle_north', '北望城垣', 'From the north', 'aerial_north'], ['headland', '渡鸦岬', 'Raven Head'],
  ]],
  ['城堡', 'Castle', [
    ['castle_south', '南崖城郭', 'South crag', 'lake'], ['castle_entrance', '正门石阶', 'Front steps', 'front_steps'], ['castle_hall_front', '大礼堂', 'Great Hall', 'castle_great_hall'],
    ['castle_bridge', '峡谷石桥', 'Gorge bridge', 'gorge'], ['castle_cloister_court', '回廊庭院', 'Cloister court', 'courtyard'], ['castle_astronomy', '天文塔', 'Astronomy Tower'],
    ['castle_ravenclaw', '拉文克劳塔', 'Ravenclaw Tower'], ['castle_harbour_basin', '地下船坞', 'Harbour', 'water_harbour'], ['castle_harbour_gate', '船坞水门', 'Harbour gate', 'cliff'],
  ]],
  ['湖山', 'Lake & land', [
    ['lite_shore', '西岸滩头', 'Western shore', 'water_shore'], ['water_boats', '泊舟处', 'Moored boats'], ['water_under_castle', '水下仰望', 'Beneath the surface'],
    ['water_village', '人鱼村落', 'Merfolk village'], ['land_beech', '湖畔山毛榉', 'Lakeside beech'], ['land_forest', '禁林', 'Forbidden Forest'],
    ['land_south_burn_falls', '南溪瀑布', 'South falls'], ['land_glen', '高地群山', 'Highlands', 'land_vista'], ['magic_lawn', '习咒草坪', 'Practice lawn', 'magic_steps'],
  ]],
  ['场地', 'Grounds', [
    ['grounds_pitch', '魁地奇球场', 'Quidditch pitch'], ['grounds_hut', '海格小屋', "Hagrid's hut"], ['grounds_willow', '打人柳', 'Whomping Willow'],
    ['grounds_greenhouses', '温室', 'Greenhouses'], ['grounds_viaduct', '高架桥', 'Viaduct'], ['grounds_village', '霍格莫德', 'Hogsmeade'],
  ]],
];

// Spells offered in the bar. Keys 1-8.
export const SPELLS = [
  ['lumos', '荧光闪烁', 'Lumos', '点亮杖尖，再施一次熄灭', 'Light the wand; cast again to douse'],
  ['patronus', '呼神护卫', 'Patronus', '召唤银鹭守护神', 'Call the silver heron guardian'],
  ['lumina', '流萤', 'Lumina', '召出成群流转的光尘', 'Conjure a swarm of drifting lights'],
  ['runes', '符文', 'Runes', '铭刻法印；按住左键可在空中书写', 'Inscribe a sigil, or drag to write in the air'],
  ['ventus', '旋风咒', 'Ventus', '唤起一阵旋风', 'Raise a whirling gust'],
  ['tempestas', '呼风唤雨', 'Tempestas', '向天空射出雷光，变换天气', 'Loose a bolt skyward to change the weather'],
  ['incendio', '火焰熊熊', 'Incendio', '掷出烈焰，或点燃近处灯火', 'Hurl flame, or kindle nearby lamps'],
  ['fireworks', '烟花', 'Fireworks', '在天际绽放烟花', 'Burst fireworks across the sky'],
];
