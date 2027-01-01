// Palette and derived materials for the Ravenclaw common room.
export const C = {
  blue: '#26365e', blueDeep: '#1a2648', blueMid: '#34487a', blueSoft: '#52648c', bluePale: '#8492ae',
  bronze: '#9c7444', bronzeDeep: '#6e4c2e', bronzePale: '#b89a6c', cream: '#c8bea8',
};

export function defineMats(W) {
  const M = W.mats;
  const def = (n, ...a) => { if (!M.ids.has(n)) M.define(n, ...a); };
  const vr = (n, base, patch) => { if (!M.ids.has(n)) M.variant(n, base, typeof patch === 'function' ? patch(M.def(base)) : patch); };

  // pale, faintly cool limestone
  def('rav_stone', 'ashlar', 4.4, '#a59f94', '#918b80', 0.8, { mac: 0.12, bump: 0.8 });
  def('rav_trim', 'trim', 2.2, '#b4ad9f', '#a19a8c', 0.68, { mac: 0.08, wear: 0.5 });
  def('rav_carved', 'carved', 1.0, '#aca496', '#988f82', 0.72, { mac: 0.08 });
  def('rav_floor', 'flag', 5.0, '#8a857c', '#736f68', 0.42, { mac: 0.15, rv: 1.2 });
  // statuary marble: almost unveined
  def('rav_marble', 'marble', 2.5, '#d6d1c8', '#c6c1b9', 0.42, { grime: 0.45, val: 0.4, bump: 0.15, wear: 0.3 });
  def('rav_diadem', 'metal', 0.4, [0.82, 0.82, 0.84], [0.45, 0.45, 0.48], 0.3, { mode: 'metal', x: 0.3, metal: 0.7 });
  def('rav_marble2', 'marble', 2.4, '#c6c0b5', '#a29d95', 0.28, { mac: 0.05, grime: 0.3 });
  def('rav_lapis', 'marble', 2.0, '#1a2a52', '#6e6a70', 0.24, { grime: 0.2 });
  def('rav_slate', 'marble', 2.6, '#2c3240', '#5a6070', 0.3, {});

  // metals
  def('rav_bronze', 'metal', 0.7, [0.62, 0.34, 0.13], [0.2, 0.12, 0.06], 0.36, { mode: 'metal', x: 0.45, metal: 0.9 });
  def('rav_bronze_dk', 'metal', 0.8, [0.42, 0.24, 0.1], [0.14, 0.1, 0.06], 0.42, { mode: 'metal', x: 0.6, metal: 0.9 });
  def('rav_gilt', 'metal', 0.8, [0.66, 0.4, 0.15], [0.36, 0.22, 0.09], 0.4, { mode: 'metal', x: 0.35, metal: 0.6 });
  def('rav_knock', 'hammered', 0.35, [0.46, 0.24, 0.085], [0.08, 0.06, 0.04], 0.34, { mode: 'metal', x: 0.6, bump: 0.25, grime: 1.3, metal: 0.85 });

  // textiles
  def('rav_silk', 'damask', 1.3, '#1c3268', '#a87840', 0.5, { mode: 'cloth', sheen: 0.9, spec: 0.45, x: 0.35, bump: 0.6, trans: 0.15 });
  def('rav_silk_b', 'damask', 1.1, '#8a5c2c', '#c49a5c', 0.5, { mode: 'cloth', sheen: 0.9, spec: 0.45, x: 0.3, bump: 0.6, trans: 0.15 });
  def('rav_silk_p', 'linen', 0.8, [0.8, 0.8, 0.8], [0.72, 0.72, 0.72], 0.42, { mode: 'cloth', sheen: 1.0, spec: 0.5, bump: 0.35, trans: 0.2 });
  def('rav_silk_s', 'stars', 1.6, '#1c3268', '#c09050', 0.5, { mode: 'cloth', sheen: 0.9, spec: 0.45, x: 0.35, bump: 0.5, trans: 0.15 });
  def('rav_uph', 'damask', 0.7, '#22345e', '#3c4e78', 0.75, { mode: 'cloth', sheen: 0.8, spec: 0.3 });
  def('rav_carpet', 'stars', 3.4, '#141e40', '#8e7448', 0.95, { mode: 'cloth', sheen: 0.3, spec: 0.2, x: 0.1, mac: 0.12 });
  def('rav_border', 'damask', 0.9, '#16224a', '#8a6c42', 0.95, { mode: 'cloth', sheen: 0.3, spec: 0.2, x: 0.1 });
  def('rav_leather', 'leather', 0.7, '#24345a', '#1a2644', 0.45, { wear: 1.0 });

  // painted vault
  def('rav_vault', 'stars', 3.0, '#1a2a56', '#c09c5c', 0.8, { mode: 'std', val: 0.4, bump: 0.3, grime: 0.2, wear: 0 });
  def('rav_paint', 'plaster', 3.0, '#22345e', '#1c2c52', 0.8, { mac: 0.1, bump: 0.5 });
  def('rav_dado', 'plaster', 2.5, '#2a3a60', '#24345a', 0.6, { mac: 0.1, bump: 0.4 });
  def('rav_apse', 'plaster', 2.5, '#1c2c56', '#18264c', 0.8, { mac: 0.08, bump: 0.4 });

  // woods
  def('rav_wood', 'wood', 1.5, '#6e4c30', '#503420', 0.42, { mac: 0.1 });
  def('rav_wood_lt', 'wood', 1.5, '#94693e', '#74502c', 0.45, { mac: 0.1 });
  def('rav_door', 'wood', 2.4, '#6a5e50', '#463c32', 0.8, { mac: 0.3, wear: 1.0, grime: 0.9, bump: 1.5, val: 0.8 });

  // glows
  def('rav_sun', 'flat', 1, [0.5, 0.3, 0.1], null, 0.5, { mode: 'glow', em: [1.0, 0.62, 0.26], ei: 2.4, grp: 0.5, fl: 0.03, rim: 1.0 });
  def('rav_lamp', 'flat', 1, [0.3, 0.26, 0.2], null, 0.4, { mode: 'glow', em: [1.0, 0.7, 0.4], ei: 2.2, grp: 0.8, fl: 0.03, rim: 0.7 });
  def('rav_shade', 'flat', 1, [0.02, 0.05, 0.16], null, 0.4, { mode: 'glow', em: [0.2, 0.36, 1.0], ei: 0.22, grp: 0.8, fl: 0.02, rim: 0.8 });
  def('rav_moonglow', 'flat', 1, [0.3, 0.32, 0.36], null, 0.4, { mode: 'glow', em: [0.75, 0.84, 1.0], ei: 1.3, grp: 0.7, fl: 0.02, rim: 0.7 });
  def('rav_starglow', 'flat', 1, [0.5, 0.4, 0.25], null, 0.4, { mode: 'glow', em: [1.0, 0.8, 0.5], ei: 1.1, grp: 0.8, fl: 0.05, rim: 0.2 });

  vr('rav_dome', 'art_dome', (d) => ({ color: [1.25, 1.3, 1.45], params: [d.params[0], 1 / 16, d.params[2], d.params[3]], params2: [0.35, 1.1, 0.5, 0.1] }));
  vr('rav_rug', 'art_rug_round_stars', (d) => ({ color: [1.0, 1.0, 1.05], params: [d.params[0], 1 / 9, d.params[2], d.params[3]], params2: [0.1, 0, 0, 0] }));
  vr('rav_celestial', 'art_dome', (d) => ({ color: [1.6, 1.6, 1.7], roughness: 0.35, params: [d.params[0], 1, d.params[2], d.params[3]], params2: [0.4, 0.2, 0.5, 0.03] }));
  vr('rav_banner', 'art_banner_ravenclaw', { roughness: 0.55, sheen: 0.9 });
  vr('rav_spines', 'art_spines', (d) => ({ color: [1.7, 1.6, 1.55], params2: [0.5, 0, 0, 0.03] }));
}
