// Bakes one painted layer to RGBA8. Colour layers are stored sRGB-encoded; data layers raw.
import { ART_SIZE } from './layers.js';
import { canvas } from './paint.js';
import { MCG_ART } from './art_mcg.js';
import { RUNE_ART } from './art_rune.js';
import { WOOD_ART, WOOD_CUT } from './art_wood.js';

const ALL = { ...MCG_ART, ...RUNE_ART, ...WOOD_ART };
let scratch = null;
export function bakeLayer(name) {
  scratch ||= canvas(ART_SIZE);
  const g = scratch[1];
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.filter = 'none'; g.setLineDash([]);
  g.clearRect(0, 0, ART_SIZE, ART_SIZE);
  g.save();
  try { ALL[name](g); } catch (e) { console.warn('[classes2] art ' + name, e); }
  g.restore();
  const d = g.getImageData(0, 0, ART_SIZE, ART_SIZE).data;
  if (WOOD_CUT.has(name)) {
    // fill empty texels with the mean colour so mips do not fringe dark
    let r = 0, gg = 0, b = 0, n = 0;
    for (let i = 0; i < d.length; i += 28) if (d[i + 3] > 200) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++; }
    n ||= 1; r /= n; gg /= n; b /= n;
    for (let i = 0; i < d.length; i += 4) { const a = d[i + 3]; if (a < 128) { const t = a / 128; d[i] = r + (d[i] - r) * t; d[i + 1] = gg + (d[i + 1] - gg) * t; d[i + 2] = b + (d[i + 2] - b) * t; } }
  } else for (let i = 3; i < d.length; i += 4) d[i] = 255;
  return new Uint8Array(d.buffer);
}
