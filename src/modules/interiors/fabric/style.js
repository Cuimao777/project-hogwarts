// Architectural style and lighting look per space.
import { rng, hashString, clamp } from '../core/geo.js';

const ERA = {
  founders: { arch: 'round', wall: 'stone_big', trim: 'trim', floor: 'flags', vault: 'barrel' },
  romanesque: { arch: 'round', wall: 'stone_warm', trim: 'trim_warm', floor: 'flags_warm', vault: 'groin' },
  earlyEnglish: { arch: 'gothic', wall: 'stone', trim: 'trim', floor: 'flags', vault: 'rib' },
  decorated: { arch: 'gothic', wall: 'stone_warm', trim: 'trim_warm', floor: 'flags_warm', vault: 'rib' },
  perpendicular: { arch: 'tudor', wall: 'stone_pale', trim: 'trim_pale', floor: 'flags', vault: 'rib' },
  towerhouse: { arch: 'segmental', wall: 'rubble', trim: 'trim', floor: 'flags_small', vault: 'barrel' },
  baronial: { arch: 'pointed', wall: 'stone_grey', trim: 'trim', floor: 'flags', vault: 'rib' },
};

export function styleFor(S) {
  const R = rng(hashString('style:' + S.id)), B = rng(hashString('bld:' + S.building));
  const era = ERA[S.bld?.style] || ERA.earlyEnglish;
  const bWall = B.pick([era.wall, era.wall, 'stone', 'stone_grey', 'stone_warm']);
  const st = {
    era: S.bld?.style || 'earlyEnglish', arch: era.arch, wall: bWall, trim: era.trim, floor: era.floor, ceil: 'vault', wood: 'oak',
    ceiling: era.vault, dado: null, dadoH: 1.3, cornice: true, plinth: true, shafts: true, tint: [1, 1, 1], bay: 5,
    doorArch: era.arch === 'round' ? 'round' : era.arch === 'tudor' ? 'tudor' : era.arch === 'segmental' ? 'segmental' : 'pointed',
    beams: 'oak_dark', fixtures: 'auto',
  };
  const k = S.kind, tags = S.tags || [];
  const plaster = () => R.pick(['plaster', 'plaster', 'plaster_ochre', 'plaster_grey', 'plaster_white']);
  if (S.underground) {
    Object.assign(st, { wall: R.pick(['rubble_dark', 'stone_big_dark', 'stone_dark']), trim: 'trim_dark', floor: 'flags_dark', ceil: 'stone_dark', ceiling: 'groin', arch: 'segmental', doorArch: 'round', cornice: false, shafts: false });
    if (S.y > 50) Object.assign(st, { wall: 'stone_warm', trim: 'trim_warm', floor: 'flags_warm', ceil: 'vault', arch: 'round' });
    if (/hufflepuff/.test(S.id)) Object.assign(st, { wall: 'earth', trim: 'oak', floor: 'flags_warm', ceil: 'earth', ceiling: 'barrel', arch: 'round', beams: 'honey', wood: 'honey' });
    if (/slytherin/.test(S.id)) Object.assign(st, { wall: 'stone_cold', ceil: 'stone_cold', ceiling: 'rib', arch: 'pointed' });
    if (k === 'cellar' || k === 'hall') st.ceiling = 'groin';
  } else switch (k) {
    case 'corridor': st.ceiling = era.vault; if (R() < 0.25 && st.era !== 'founders') st.ceiling = 'beams'; st.bay = 4.6; break;
    case 'passage': Object.assign(st, { ceiling: 'barrel', cornice: false, shafts: false, plinth: false }); break;
    case 'classroom': st.ceiling = R.pick(['beams', 'beams', 'rib', 'coffer']); if (R() < 0.5) { st.wall = plaster(); st.dado = R.pick(['panel', 'panel_dark']); } else if (R() < 0.4) st.dado = 'panel_dark'; st.floor = R.pick([era.floor, 'boards', 'boards_dark', 'flags_small']); break;
    case 'office': case 'staff': st.ceiling = R.pick(['beams', 'coffer', 'coffer']); st.wall = R() < 0.6 ? plaster() : bWall; st.dado = R.pick(['panel', 'panel_dark']); st.dadoH = R.pick([1.3, 1.6, 2.4]); st.floor = R.pick(['boards', 'boards_dark', 'parquet']); break;
    case 'study': st.ceiling = R.pick(['beams', 'coffer', 'rib']); st.wall = R() < 0.5 ? plaster() : bWall; st.dado = R() < 0.7 ? 'panel' : null; st.floor = R.pick(['boards', 'boards_dark', 'parquet', era.floor]); break;
    case 'quarters': st.ceiling = R.pick(['beams', 'coffer', 'flat']); st.wall = R.pick(['plaster', 'plaster_tint', 'plaster_tint', 'plaster_ochre']); if (st.wall === 'plaster_tint') st.tint = R.pick([[0.75, 0.62, 0.5], [0.6, 0.68, 0.58], [0.6, 0.64, 0.75], [0.8, 0.6, 0.55], [0.82, 0.74, 0.55]]); st.dado = R.pick(['panel', 'panel_dark']); st.dadoH = 1.1; st.floor = R.pick(['boards', 'parquet', 'boards_dark']); break;
    case 'gallery': case 'antechamber': st.ceiling = R.pick(['rib', 'coffer', 'rib']); st.floor = R.pick(['checker', 'parquet', 'flags_pale', 'tiles']); st.dado = R() < 0.5 ? 'panel_dark' : null; break;
    case 'store': Object.assign(st, { ceiling: 'beams', wall: R.pick(['rubble', bWall, 'rubble_warm']), floor: R.pick(['flags_small', 'boards_worn']), cornice: false, shafts: false, wood: 'wood_raw' }); break;
    case 'disused': Object.assign(st, { ceiling: R.pick(['beams', 'rib', 'flat']), wall: R.pick(['plaster_grey', bWall, 'rubble']), floor: R.pick(['boards_worn', era.floor]), tint: [0.8, 0.78, 0.75] }); break;
    case 'attic': Object.assign(st, { ceiling: 'roof', wall: 'rubble', floor: 'boards_worn', ceil: 'planks_grey', cornice: false, shafts: false, plinth: false, beams: 'wood_grey' }); break;
    case 'landing': case 'tower_room': st.ceiling = S.shape === 'round' ? R.pick(['dome', 'dome', 'radial']) : R.pick(['rib', 'beams']); st.floor = k === 'tower_room' && R() < 0.5 ? 'boards' : era.floor; break;
    case 'cellar': Object.assign(st, { ceiling: 'groin', wall: 'rubble' }); break;
    default: st.ceiling = R.pick(['rib', 'beams']);
  }
  if (tags.includes('vaulted')) st.ceiling = 'groin';
  if (k === 'passage') { st.ceiling = 'barrel'; st.cornice = st.shafts = st.plinth = false; st.dado = null; }
  if (S.shape === 'round' && !['dome', 'radial', 'flat', 'cone'].includes(st.ceiling)) st.ceiling = 'dome';
  return st;
}

export function lookFor(S, windows = S.windows) {
  const k = S.kind, tags = S.tags || [];
  let area = 0, nx = 0, nz = 0, see = false;
  for (const w of windows) { const a = w.width * w.height * (w.open ? 1.2 : 0.85); area += a; nx -= w.n[0] * a; nz -= w.n[1] * a; if (w.see) see = true; }
  const per = S.shape === 'round' ? 6.28 * S.r : 4 * Math.sqrt(S.area);
  const surf = 2 * S.area + per * S.h;
  let day = clamp((area / Math.max(surf, 20)) * 5.5, 0, 0.5);
  if (area > 0) day = Math.max(day, 0.1);
  const L = {
    bounce: [0.15, 0.088, 0.045], day, winDir: area > 0 ? [nx / area, nz / area] : [0, 0], base: [0.012, 0.013, 0.017],
    sun: see ? 1 : 0, damp: 0, grime: 0.5, haze: S.area > 500 || S.h > 9 ? 0.006 : 0, fill: [0, 0, 0], topFall: 0.65, min: 0.0, gain: 1,
  };
  if (k === 'corridor' || k === 'landing' || k === 'passage' || k === 'core') { L.min = 0.45; L.bounce = [0.11, 0.064, 0.033]; if (!area && !S.underground) L.day = 0.04; }
  else if (k === 'disused' || k === 'attic' || k === 'store' || k === 'secret') { L.min = 0.12; L.grime = 0.9; L.bounce = [0.1, 0.065, 0.04]; L.base = [0.02, 0.021, 0.026]; }
  else { L.min = S.named ? 0.5 : 0.18; }
  if (S.hero) L.min = 0.7;
  if (!area && !S.underground && !L.day) L.day = 0.03;
  if (S.underground) { L.day = 0; L.sun = 0; L.damp = S.y < 50 ? 0.45 : 0.1; L.grime = 0.8; L.min = Math.max(L.min, 0.5); L.base = [0.012, 0.016, 0.018]; }
  if (tags.includes('damp')) L.damp = 0.8;
  if (tags.includes('cold') || tags.includes('dungeon')) { L.bounce = [0.1, 0.07, 0.045]; L.fill = [0.008, 0.016, 0.016]; }
  if (tags.includes('bright')) { L.bounce = [0.24, 0.15, 0.075]; L.min = 0.8; }
  if (tags.includes('dark')) { L.day *= 0.35; L.bounce = [0.08, 0.05, 0.03]; L.min = 0.35; }
  if (tags.includes('open_windows')) { L.day = 0.6; L.min = 0.3; }
  if (S.outdoor) { L.day = 1.2; L.sun = 1; L.bounce = [0, 0, 0]; L.winDir = [0, 0]; L.topFall = 1; }
  return L;
}
