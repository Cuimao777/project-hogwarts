import { defineMat } from '../../core/matdefs.js';

// Cooler, greyer stone than the default so that lamplight and daylight carry the colour.
defineMat('well_wall', 'bigashlar', [0.165, 0.155, 0.142], { rough: 0.86, macro: 1 });
defineMat('well_wall2', 'ashlar', [0.2, 0.192, 0.178], { rough: 0.85, macro: 1, size: 5 });
defineMat('well_body', 'ashlar', [0.175, 0.166, 0.153], { rough: 0.82, macro: 0.7, size: 3.2, bump: 0.8 });
defineMat('well_body2', 'ashlar', [0.18, 0.174, 0.165], { rough: 0.78, macro: 0.4, size: 3, bump: 0.8 });
defineMat('well_trim', 'trim', [0.225, 0.212, 0.192], { rough: 0.72, macro: 0.6, bump: 0.45 });
defineMat('well_trim2', 'trim', [0.245, 0.233, 0.215], { rough: 0.62, macro: 0.4, bump: 0.4 });
defineMat('well_rib', 'trim', [0.185, 0.177, 0.165], { rough: 0.75, macro: 0.6, bump: 0.45 });
defineMat('well_tread', 'trim', [0.23, 0.218, 0.2], { rough: 0.55, macro: 0.6, size: 3, bump: 0.5 });
defineMat('well_tread2', 'trim', [0.235, 0.225, 0.21], { rough: 0.5, macro: 0.3, size: 3, bump: 0.5 });
defineMat('well_floor', 'flags', [0.17, 0.16, 0.148], { rough: 0.6, macro: 1 });
defineMat('well_soffit', 'ashlar', [0.17, 0.162, 0.152], { rough: 0.9, macro: 0.8, size: 2.2, bump: 0.55 });
defineMat('well_vault', 'ashlar', [0.22, 0.215, 0.205], { rough: 0.9, macro: 0.8, size: 3, bump: 0.6 });
defineMat('well_marble', 'marble', [0.4, 0.385, 0.36], { mode: 'marble', color2: [0.22, 0.21, 0.2], rough: 0.42 });
defineMat('well_lamp', null, [0.3, 0.2, 0.12], { mode: 'glow', emit: 2.6 });
defineMat('well_lamp2', null, [0.3, 0.2, 0.12], { mode: 'crystal', emit: 1.6 });
defineMat('well_rune', null, [0.25, 0.17, 0.08], { mode: 'glow', emit: 2.2 });
defineMat('well_oculus', null, [0.5, 0.5, 0.5], { mode: 'window', emit: 0.7 });
