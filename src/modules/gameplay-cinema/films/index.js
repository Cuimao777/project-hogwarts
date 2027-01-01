import { blackLake, blackLake15 } from './black_lake.js';
import { candleGalaxy } from './candle_galaxy.js';
import { blizzard } from './blizzard.js';
import { stairsAwaken } from './stairs_awaken.js';
import { year } from './year.js';
import { tour } from './tour.js';
import { AMBIENT } from './ambient.js';

export const FILMS = [tour, blackLake, blackLake15, candleGalaxy, blizzard, stairsAwaken, year, ...AMBIENT];

export const ALIASES = {
  demo: 'tour', showcase: 'tour', flagship: 'tour', hogwarts: 'tour',
  auto: 'attract', loop: 'attract', ambient: 'attract', cinematic: 'attract', idle: 'attract',
  s1: 'black_lake', lake: 'black_lake', blacklake: 'black_lake', 'black-lake': 'black_lake',
  trailer: 'black_lake_15', lake15: 'black_lake_15', black_lake15: 'black_lake_15',
  s2: 'candle_galaxy', candles: 'candle_galaxy', galaxy: 'candle_galaxy', hall: 'candle_galaxy',
  s3: 'blizzard', snow: 'blizzard', storm: 'blizzard',
  s4: 'stairs_awaken', stairs: 'stairs_awaken', staircase: 'stairs_awaken',
  s5: 'year', seasons: 'year', timelapse: 'year',
};

/** Order of the attract loop: a gentle piece, then a spectacle. */
export const ATTRACT = ['amb_evening', 'black_lake', 'amb_houses', 'candle_galaxy', 'amb_morning', 'stairs_awaken', 'amb_wilds', 'year', 'amb_halls', 'blizzard', 'amb_winter', 'amb_heavens', 'tour', 'amb_starlight'];
