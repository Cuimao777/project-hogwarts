// Students & staff workstream: crowd simulation (sim/), character art and animation (art/), `npcs` service.
// See docs/status/npcs.md.
import { createModule } from './main.js';

const mod = createModule('characters');
// the mesh library is fetched or built in a worker while earlier modules load
mod.prepare ||= async (ctx) => { try { (await import('./art/libCache.js')).prepareLibrary(ctx); } catch { /* built in init instead */ } };
export default mod;
