// Assembles the content packs. Each pack lives in packs/<name>/index.js and default-exports a pack object.
// Packs load independently so that one broken pack cannot take the module down.
import { registerProps } from './kit/props.js';
import { defaultFixtures, coreLights } from './kit/lighting.js';
import { genericDress } from './kit/generic.js';

export const PACKS = ['well', 'special', 'filler', 'library', 'towers', 'dungeons', 'classes', 'classes2', 'clock', 'domestic', 'civic', 'minor'];

export async function loadContent(W, only) {
  W.use({ name: 'base', kit: registerProps, generic: genericDress, fixtures: defaultFixtures });
  W.coreLights = (cell, rec, g) => coreLights(W, cell, rec, g);
  const names = only ? only.filter((n) => n && n !== 'none') : PACKS;
  const mods = await Promise.all(names.map(async (n) => {
    const [dir, file] = n.split('/'); try { return [dir, await import(`./packs/${dir}/${file || 'index'}.js`)]; } catch (e) { W.fail('pack ' + n, e); return [n, null]; }
  }));
  for (const [n, m] of mods) if (m?.default) { try { W.use(Object.assign({ name: n }, m.default)); } catch (e) { W.fail('pack ' + n, e); } }
}
